import pool from '../../config/db.js';

export async function insertSupplier(connection, supplier) {
  const [result] = await connection.execute(
    `INSERT INTO suppliers
      (name, phone, email, address, created_at, updated_at)
     VALUES (?, ?, ?, ?, UTC_TIMESTAMP(), UTC_TIMESTAMP())`,
    [
      supplier.name,
      supplier.phone,
      supplier.email,
      supplier.address,
    ],
  );

  return result.insertId;
}

export async function findSupplierById(id, connection = pool) {
  const [rows] = await connection.execute(
    `SELECT id, name, phone, email, address, created_at, updated_at
     FROM suppliers
     WHERE id = ?
     LIMIT 1`,
    [id],
  );

  return rows[0] ?? null;
}

function buildFilter(q) {
  if (q === undefined) {
    return { where: '', values: [] };
  }

  const escaped = q.replace(/[=%_]/g, (character) => `=${character}`);
  const pattern = `%${escaped}%`;

  return {
    where: `WHERE name LIKE ? ESCAPE '='
               OR phone LIKE ? ESCAPE '='
               OR email LIKE ? ESCAPE '='`,
    values: [pattern, pattern, pattern],
  };
}

export async function countSuppliers(connection, q) {
  const { where, values } = buildFilter(q);

  const [rows] = await connection.execute(
    `SELECT COUNT(*) AS total FROM suppliers ${where}`,
    values,
  );

  return Number(rows[0].total);
}

export async function findSuppliers(connection, filters) {
  const { where, values } = buildFilter(filters.q);

  const [rows] = await connection.query(
    `SELECT id, name, phone, email, address, created_at, updated_at
     FROM suppliers
     ${where}
     ORDER BY id DESC
     LIMIT ? OFFSET ?`,
    [...values, filters.pageSize, filters.offset],
  );

  return rows;
}