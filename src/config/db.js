import mysql from 'mysql2/promise';
import { dbConfig } from './env.js';

const pool = mysql.createPool({
  ...dbConfig,
   timezone:'Z',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  connectTimeout: 10000,
    // Chỉ cho phép lấy khóa công khai khi kết nối MySQL local.
  allowPublicKeyRetrieval:
  dbConfig.host === '127.0.0.1' || dbConfig.host === 'localhost',
});

export async function testConnection() {
  const connection = await pool.getConnection();

  try {
    await connection.ping();
  } finally {
    connection.release();
  }
}

export default pool;