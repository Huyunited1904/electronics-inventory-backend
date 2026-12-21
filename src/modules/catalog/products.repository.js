export async function findCategoryById(connection, categoryId) {
  const [rows] = await connection.execute(
    'SELECT id FROM categories WHERE id = ? LIMIT 1',
    [categoryId],
  );

  return rows[0] ?? null;
}

export async function insertProduct(connection, product) {
  const [result] = await connection.execute(
    `INSERT INTO products
      (sku, name, category_id, sale_price, active, created_at, updated_at)
     VALUES (?, ?, ?, ?, TRUE, UTC_TIMESTAMP(), UTC_TIMESTAMP())`,
    [
      product.sku,
      product.name,
      product.categoryId,
      product.salePrice,
    ],
  );

  return result.insertId;
}

export async function insertInitialInventory(connection, productId) {
  await connection.execute(
    `INSERT INTO inventory (product_id, quantity, updated_at)
     VALUES (?, 0, UTC_TIMESTAMP())`,
    [productId],
  );
}

export async function findProductById(connection, productId) {
  const [rows] = await connection.execute(
    `SELECT id, sku, name, category_id, sale_price,
            active, created_at, updated_at
     FROM products
     WHERE id = ?
     LIMIT 1`,
    [productId],
  );

  return rows[0] ?? null;
}

function buildProductFilter({ q, categoryId, active }) {
  const conditions = [];
  const values = [];

  if (q !== undefined) {
    // Escape ký tự đặc biệt để tìm % và _ như ký tự thông thường.
    const escaped = q.replace(/[=%_]/g, (character) => `=${character}`);
    const pattern = `%${escaped}%`;

    conditions.push(
      "(name LIKE ? ESCAPE '=' OR sku LIKE ? ESCAPE '=')",
    );
    values.push(pattern, pattern);
  }

  if (categoryId !== undefined) {
    conditions.push('category_id = ?');
    values.push(categoryId);
  }

  if (active !== undefined) {
    conditions.push('active = ?');
    values.push(active);
  }

  return {
    where: conditions.length > 0
      ? `WHERE ${conditions.join(' AND ')}`
      : '',
    values,
  };
}

export async function countProducts(connection, filters) {
  const { where, values } = buildProductFilter(filters);

  const [rows] = await connection.execute(
    `SELECT COUNT(*) AS total FROM products ${where}`,
    values,
  );

  return Number(rows[0].total);
}

export async function findProducts(connection, filters) {
  const { where, values } = buildProductFilter(filters);

  const [rows] = await connection.query(
    `SELECT id, sku, name, category_id, sale_price,
            active, created_at, updated_at
     FROM products
     ${where}
     ORDER BY id DESC
     LIMIT ? OFFSET ?`,
    [...values, filters.pageSize, filters.offset],
  );

  return rows;
}