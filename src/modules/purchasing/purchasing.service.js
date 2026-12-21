import pool from '../../config/db.js';
import { AppError } from '../../utils/app-error.js';
import * as repository from './purchasing.repository.js';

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
        console.error('Rollback phiếu nhập thất bại.');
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

// Tính tiền bằng số nguyên đơn vị 1/100, tránh số thực JavaScript.
function toMinorUnits(value) {
  const [integer, fraction = ''] = value.split('.');
  return BigInt(integer) * 100n + BigInt(fraction.padEnd(2, '0'));
}

function formatMoney(value) {
  return `${value / 100n}.${String(value % 100n).padStart(2, '0')}`;
}

function itemResponse(row) {
  const lineTotal = toMinorUnits(row.unit_cost) * BigInt(row.quantity);

  return {
    id: row.id,
    productId: row.product_id,
    quantity: row.quantity,
    unitCost: row.unit_cost,
    lineTotal: formatMoney(lineTotal),
  };
}

async function readReceipt(connection, id) {
  const receipt = await repository.findReceipt(connection, id);

  if (!receipt) {
    throw new AppError(
      404,
      'STOCK_RECEIPT_NOT_FOUND',
      'Phiếu nhập không tồn tại.',
    );
  }

  const rows = await repository.findReceiptItems(connection, id);
  const items = rows.map(itemResponse);

  const total = rows.reduce(
    (sum, row) =>
      sum + toMinorUnits(row.unit_cost) * BigInt(row.quantity),
    0n,
  );

  return {
    id: receipt.id,
    supplierId: receipt.supplier_id,
    createdBy: receipt.created_by,
    status: receipt.status,
    createdAt: receipt.created_at.toISOString(),
    confirmedBy: receipt.confirmed_by,
    confirmedAt: receipt.confirmed_at?.toISOString() ?? null,
    itemCount: items.length,
    totalAmount: formatMoney(total),
    items,
  };
}

async function lockEditableReceipt(connection, id, user, confirming = false) {
  const receipt = await repository.findReceipt(connection, id, true);

  if (!receipt) {
    throw new AppError(
      404,
      'STOCK_RECEIPT_NOT_FOUND',
      'Phiếu nhập không tồn tại.',
    );
  }

  if (user.role !== 'ADMIN' && receipt.created_by !== user.id) {
    throw new AppError(
      403,
      'FORBIDDEN',
      'Bạn không có quyền thao tác phiếu nhập này.',
    );
  }

  if (receipt.status !== 'DRAFT') {
    let code = 'STOCK_RECEIPT_NOT_DRAFT';

    if (confirming) {
      code = receipt.status === 'CONFIRMED'
        ? 'STOCK_RECEIPT_ALREADY_CONFIRMED'
        : 'STOCK_RECEIPT_CANCELLED';
    }

    throw new AppError(
      409,
      code,
      'Phiếu nhập không còn ở trạng thái nháp.',
    );
  }

  return receipt;
}

export async function createReceipt({ supplierId }, user) {
  return inTransaction(async (connection) => {
    const supplier = await repository.findSupplier(connection, supplierId);

    if (!supplier) {
      throw new AppError(
        404,
        'SUPPLIER_NOT_FOUND',
        'Nhà cung cấp không tồn tại.',
      );
    }

    const id = await repository.insertReceipt(
      connection,
      supplierId,
      user.id,
    );

    return readReceipt(connection, id);
  });
}

export async function getReceipt(id) {
  return inTransaction((connection) => readReceipt(connection, id));
}

export async function addReceiptItem(receiptId, item, user) {
  try {
    return await inTransaction(async (connection) => {
      await lockEditableReceipt(connection, receiptId, user);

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

      const id = await repository.insertReceiptItem(
        connection,
        receiptId,
        item,
      );

      return itemResponse({
        id,
        product_id: item.productId,
        quantity: item.quantity,
        unit_cost: item.unitCost,
      });
    });
  } catch (error) {
    if (
      error.code === 'ER_DUP_ENTRY' &&
      error.sqlMessage?.includes('uq_stock_receipt_items_product')
    ) {
      throw new AppError(
        409,
        'STOCK_RECEIPT_PRODUCT_ALREADY_EXISTS',
        'Sản phẩm đã có trong phiếu nhập.',
      );
    }

    throw error;
  }
}

export async function confirmReceipt(receiptId, user) {
  return inTransaction(async (connection) => {
    const receipt = await lockEditableReceipt(
      connection,
      receiptId,
      user,
      true,
    );

    const items = await repository.findReceiptItems(connection, receiptId);

    if (items.length === 0) {
      throw new AppError(
        409,
        'STOCK_RECEIPT_EMPTY',
        'Không thể xác nhận phiếu nhập rỗng.',
      );
    }

    const supplier = await repository.findSupplier(
      connection,
      receipt.supplier_id,
    );

    if (!supplier) {
      throw new Error('Phiếu nhập tham chiếu nhà cung cấp không tồn tại.');
    }

    // Luôn khóa sản phẩm theo ID tăng dần.
    const sortedItems = [...items].sort(
      (a, b) => a.product_id - b.product_id,
    );

    for (const item of sortedItems) {
      const product = await repository.findProductForUpdate(
        connection,
        item.product_id,
      );

      if (!product) {
        throw new Error('Dòng phiếu nhập tham chiếu sản phẩm không tồn tại.');
      }

      if (!product.active) {
        throw new AppError(
          409,
          'PRODUCT_INACTIVE',
          'Phiếu chứa sản phẩm đã ngừng kinh doanh.',
        );
      }
    }

    // Khóa và kiểm tra toàn bộ tồn trước khi cập nhật.
    for (const item of sortedItems) {
      const inventory = await repository.findInventoryForUpdate(
        connection,
        item.product_id,
      );

      if (!inventory) {
        throw new Error('Sản phẩm thiếu dòng tồn kho.');
      }

      if (inventory.quantity > 2147483647 - item.quantity) {
        throw new AppError(
          409,
          'INVENTORY_QUANTITY_OVERFLOW',
          'Tồn kho sau nhập vượt giới hạn cho phép.',
        );
      }
    }

    for (const item of sortedItems) {
      const affectedRows = await repository.increaseInventory(
        connection,
        item.product_id,
        item.quantity,
      );

      if (affectedRows !== 1) {
        throw new Error('Cập nhật tồn kho không thành công.');
      }
    }

    const affectedRows = await repository.markReceiptConfirmed(
      connection,
      receiptId,
      user.id,
    );

    if (affectedRows !== 1) {
      throw new Error('Cập nhật trạng thái phiếu nhập không thành công.');
    }

    return readReceipt(connection, receiptId);
  });
}