import pool from '../../config/db.js';

export async function findUserByEmail(email) {
  const [rows] = await pool.execute(
    `SELECT id, full_name, email, password_hash, role, active
     FROM users
     WHERE email = ?
     LIMIT 1`,
    [email],
  );

  return rows[0] ?? null;
}