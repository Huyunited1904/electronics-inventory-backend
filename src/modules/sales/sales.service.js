import pool from '../../config/db.js';
import { AppError } from '../../utils/app-error.js';
import * as repository from './sales.repository.js';

async function inTransaction(work) {
  const connection = await pool.getConnection();
  let started = false;
  let broken = false;

  try {
    await connection.query(
      'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ',
    );

    await connection.beginTransaction();
    started = true;

    const result = await work(connection);

    await connection.commit();
    started = false;

    return result;
  } catch (error) {
    if (started) {
      try {
        await connection.rollback();
      } catch {
        broken = true;
        console.error('Rollback đơn bán thất bại.');
      }
    }

    throw error;
  } finally {
    if (broken) {
      connection.destroy();
    } else {
      connection.release();
    }
  }
}

// Tính tiền bằng số nguyên theo đơn vị 1/100.
function toMinorUnits(value) {
  const [integer, fraction = ''] = value.split('.');

  return BigInt(integer) * 100n
    + BigInt(fraction.padEnd(2, '0'));
}

function formatMoney(value) {
  return `${value / 100n}.${String(value % 100n).padStart(2, '0')}`;
}

function itemResponse(row) {
  const lineTotal = toMinorUnits(row.unit_price)
    * BigInt(row.quantity);

  return {
    id: row.id,
    productId: row.product_id,
    quantity: row.quantity,
    unitPrice: row.unit_price,
    lineTotal: formatMoney(lineTotal),
  };
}

async function readSalesOrder(connection, id) {
  const order = await repository.findSalesOrder(connection, id);

  if (!order) {
    throw new AppError(
      404,
      'SALES_ORDER_NOT_FOUND',
      'Đơn bán không tồn tại.',
    );
  }

  const rows = await repository.findSalesOrderItems(connection, id);
  const items = rows.map(itemResponse);

  const total = rows.reduce(
    (sum, row) =>
      sum + toMinorUnits(row.unit_price) * BigInt(row.quantity),
    0n,
  );

  return {
    id: order.id,
    createdBy: order.created_by,
    status: order.status,
    createdAt: order.created_at.toISOString(),
    confirmedBy: order.confirmed_by,
    confirmedAt: order.confirmed_at?.toISOString() ?? null,
    itemCount: items.length,
    totalAmount: formatMoney(total),
    items,
  };
}

async function lockEditableSalesOrder(
  connection,
  id,
  user,
  confirming = false,
) {
  const order = await repository.findSalesOrder(
    connection,
    id,
    true,
  );

  if (!order) {
    throw new AppError(
      404,
      'SALES_ORDER_NOT_FOUND',
      'Đơn bán không tồn tại.',
    );
  }

  if (user.role !== 'ADMIN' && order.created_by !== user.id) {
    throw new AppError(
      403,
      'FORBIDDEN',
      'Bạn không có quyền thao tác đơn bán này.',
    );
  }

  if (order.status !== 'DRAFT') {
    let code = 'SALES_ORDER_NOT_DRAFT';

    if (confirming) {
      code = order.status === 'CONFIRMED'
        ? 'SALES_ORDER_ALREADY_CONFIRMED'
        : 'SALES_ORDER_CANCELLED';
    }

    throw new AppError(
      409,
      code,
      'Đơn bán không còn ở trạng thái nháp.',
    );
  }

  return order;
}

export async function createSalesOrder(user) {
  return inTransaction(async (connection) => {
    const id = await repository.insertSalesOrder(
      connection,
      user.id,
    );

    return readSalesOrder(connection, id);
  });
}

export async function getSalesOrder(id) {
  return inTransaction(
    (connection) => readSalesOrder(connection, id),
  );
}

export async function addSalesOrderItem(orderId, item, user) {
  try {
    return await inTransaction(async (connection) => {
      await lockEditableSalesOrder(connection, orderId, user);

      const product = await repository.findProductForUpdate(
        connection,
        item.productId,
      );

      if (!product) {
        throw new AppError(
          404,
          'PRODUCT_NOT_FOUND',
          'Sản phẩm không tồn tại.',
        );
      }

      if (!product.active) {
        throw new AppError(
          409,
          'PRODUCT_INACTIVE',
          'Sản phẩm đã ngừng kinh doanh.',
        );
      }

      // Giá do backend lấy từ sản phẩm, không nhận từ client.
      const unitPrice = product.sale_price;

      const id = await repository.insertSalesOrderItem(
        connection,
        orderId,
        {
          productId: item.productId,
          quantity: item.quantity,
          unitPrice,
        },
      );

      return itemResponse({
        id,
        product_id: item.productId,
        quantity: item.quantity,
        unit_price: unitPrice,
      });
    });
  } catch (error) {
    if (
      error.code === 'ER_DUP_ENTRY'
      && error.sqlMessage?.includes('uq_sales_order_items_product')
    ) {
      throw new AppError(
        409,
        'SALES_ORDER_PRODUCT_ALREADY_EXISTS',
        'Sản phẩm đã có trong đơn bán.',
      );
    }

    throw error;
  }
}

export async function confirmSalesOrder(orderId, user) {
  return inTransaction(async (connection) => {
    await lockEditableSalesOrder(
      connection,
      orderId,
      user,
      true,
    );

    const items = await repository.findSalesOrderItems(
      connection,
      orderId,
    );

    if (items.length === 0) {
      throw new AppError(
        409,
        'SALES_ORDER_EMPTY',
        'Không thể xác nhận đơn bán rỗng.',
      );
    }

    // Cùng thứ tự khóa sản phẩm như luồng nhập hàng.
    const sortedItems = [...items].sort(
      (a, b) => a.product_id - b.product_id,
    );

    for (const item of sortedItems) {
      const product = await repository.findProductForUpdate(
        connection,
        item.product_id,
      );

      if (!product) {
        throw new Error(
          'Dòng đơn bán tham chiếu sản phẩm không tồn tại.',
        );
      }

      if (!product.active) {
        throw new AppError(
          409,
          'PRODUCT_INACTIVE',
          'Đơn bán chứa sản phẩm đã ngừng kinh doanh.',
        );
      }
    }

    // Khóa và kiểm tra đủ tồn cho tất cả sản phẩm.
    for (const item of sortedItems) {
      const inventory = await repository.findInventoryForUpdate(
        connection,
        item.product_id,
      );

      if (!inventory) {
        throw new Error('Sản phẩm thiếu dòng tồn kho.');
      }

      if (inventory.quantity < item.quantity) {
        throw new AppError(
          409,
          'INSUFFICIENT_STOCK',
          'Số lượng tồn kho không đủ.',
          {
            productId: item.product_id,
            requestedQuantity: item.quantity,
            availableQuantity: inventory.quantity,
          },
        );
      }
    }

    // Chỉ bắt đầu trừ sau khi đã kiểm tra đủ tất cả mặt hàng.
    for (const item of sortedItems) {
      const affectedRows = await repository.decreaseInventory(
        connection,
        item.product_id,
        item.quantity,
      );

      if (affectedRows !== 1) {
        throw new Error('Cập nhật tồn kho không thành công.');
      }
    }

    const affectedRows = await repository.markSalesOrderConfirmed(
      connection,
      orderId,
      user.id,
    );

    if (affectedRows !== 1) {
      throw new Error(
        'Cập nhật trạng thái đơn bán không thành công.',
      );
    }

    return readSalesOrder(connection, orderId);
  });
}