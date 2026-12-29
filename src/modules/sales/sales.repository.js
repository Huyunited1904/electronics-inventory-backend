export async function insertSalesOrder(connection, createdBy) {
  const [result] = await connection.execute(
    `INSERT INTO sales_orders
      (created_by, status, created_at)
     VALUES (?, 'DRAFT', UTC_TIMESTAMP())`,
    [createdBy],
  );

  return result.insertId;
}

export async function findSalesOrder(connection, id, lock = false) {
  const [rows] = await connection.execute(
    `SELECT
       id,
       created_by,
       status,
       created_at,
       confirmed_by,
       confirmed_at
     FROM sales_orders
     WHERE id = ?
     ${lock ? 'FOR UPDATE' : ''}`,
    [id],
  );

  return rows[0] ?? null;
}

export async function findSalesOrderItems(connection, orderId) {
  const [rows] = await connection.execute(
    `SELECT
       id,
       order_id,
       product_id,
       quantity,
       unit_price
     FROM sales_order_items
     WHERE order_id = ?
     ORDER BY id ASC`,
    [orderId],
  );

  return rows;
}

export async function findProductForUpdate(connection, productId) {
  const [rows] = await connection.execute(
    `SELECT id, active, sale_price
     FROM products
     WHERE id = ?
     FOR UPDATE`,
    [productId],
  );

  return rows[0] ?? null;
}

export async function insertSalesOrderItem(
  connection,
  orderId,
  { productId, quantity, unitPrice },
) {
  const [result] = await connection.execute(
    `INSERT INTO sales_order_items
      (order_id, product_id, quantity, unit_price)
     VALUES (?, ?, ?, ?)`,
    [orderId, productId, quantity, unitPrice],
  );

  return result.insertId;
}

export async function findInventoryForUpdate(connection, productId) {
  const [rows] = await connection.execute(
    `SELECT product_id, quantity
     FROM inventory
     WHERE product_id = ?
     FOR UPDATE`,
    [productId],
  );

  return rows[0] ?? null;
}

export async function decreaseInventory(
  connection,
  productId,
  quantity,
) {
  const [result] = await connection.execute(
    `UPDATE inventory
     SET quantity = quantity - ?,
         updated_at = UTC_TIMESTAMP()
     WHERE product_id = ?
       AND quantity >= ?`,
    [quantity, productId, quantity],
  );

  return result.affectedRows;
}

export async function markSalesOrderConfirmed(
  connection,
  orderId,
  confirmedBy,
) {
  const [result] = await connection.execute(
    `UPDATE sales_orders
     SET status = 'CONFIRMED',
         confirmed_by = ?,
         confirmed_at = UTC_TIMESTAMP()
     WHERE id = ?
       AND status = 'DRAFT'`,
    [confirmedBy, orderId],
  );

  return result.affectedRows;
}