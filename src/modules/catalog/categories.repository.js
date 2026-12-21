import pool from '../../config/db.js';

export async function insertCategory(name) {
  const [result] = await pool.execute(
    'INSERT INTO categories (name) VALUES (?)',
    [name],
  );

  return {
    id: result.insertId,
    name,
  };
}

export async function countCategories(connection) {
  const [rows] = await connection.execute(
    'SELECT COUNT(*) AS total FROM categories',
  );

  return Number(rows[0].total);
}

export async function findCategories(connection, limit, offset) {
  const [rows] = await connection.query(
    `SELECT id, name
     FROM categories
     ORDER BY id ASC
     LIMIT ? OFFSET ?`,
    [limit, offset],
  );

  return rows;
}