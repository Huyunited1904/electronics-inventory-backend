export async function findSupplier(connection, supplierId) {
  const [rows] = await connection.execute(
    'SELECT id FROM suppliers WHERE id = ? LIMIT 1',
    [supplierId],
  );

  return rows[0] ?? null;
}

export async function insertReceipt(connection, supplierId, userId) {
  const [result] = await connection.execute(
    `INSERT INTO stock_receipts
      (supplier_id, created_by, status, created_at)
     VALUES (?, ?, 'DRAFT', UTC_TIMESTAMP())`,
    [supplierId, userId],
  );

  return result.insertId;
}

export async function findReceipt(connection, receiptId, lock = false) {
  const [rows] = await connection.execute(
    `SELECT id, supplier_id, created_by, status,
            created_at, confirmed_by, confirmed_at
     FROM stock_receipts
     WHERE id = ?
     ${lock ? 'FOR UPDATE' : ''}`,
    [receiptId],
  );

  return rows[0] ?? null;
}

export async function findReceiptItems(connection, receiptId) {
  const [rows] = await connection.execute(
    `SELECT id, product_id, quantity, unit_cost
     FROM stock_receipt_items
     WHERE receipt_id = ?
     ORDER BY id ASC`,
    [receiptId],
  );

  return rows;
}

export async function findProductForUpdate(connection, productId) {
  const [rows] = await connection.execute(
    `SELECT id, active
     FROM products
     WHERE id = ?
     FOR UPDATE`,
    [productId],
  );

  return rows[0] ?? null;
}

export async function insertReceiptItem(connection, receiptId, item) {
  const [result] = await connection.execute(
    `INSERT INTO stock_receipt_items
      (receipt_id, product_id, quantity, unit_cost)
     VALUES (?, ?, ?, ?)`,
    [receiptId, item.productId, item.quantity, item.unitCost],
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

export async function increaseInventory(connection, productId, quantity) {
  const [result] = await connection.execute(
    `UPDATE inventory
     SET quantity = quantity + ?,
         updated_at = UTC_TIMESTAMP()
     WHERE product_id = ?
       AND quantity <= ?`,
    [quantity, productId, 2147483647 - quantity],
  );

  return result.affectedRows;
}

export async function markReceiptConfirmed(connection, receiptId, userId) {
  const [result] = await connection.execute(
    `UPDATE stock_receipts
     SET status = 'CONFIRMED',
         confirmed_by = ?,
         confirmed_at = UTC_TIMESTAMP()
     WHERE id = ?
       AND status = 'DRAFT'`,
    [userId, receiptId],
  );

  return result.affectedRows;
}