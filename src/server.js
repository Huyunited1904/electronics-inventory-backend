import app from './app.js';
import { port } from './config/env.js';
import pool, { testConnection } from './config/db.js';

async function startServer() {
  try {
    await testConnection();

    console.log('Kết nối MySQL thành công.');

    const server = app.listen(port, () => {
      console.log(`Server đang chạy tại http://localhost:${port}`);
    });

    server.on('error', (error) => {
      console.error('Không thể mở server HTTP:', error.message);

      pool.end().catch(() => {}).finally(() => {
        process.exitCode = 1;
      });
    });
  } catch (error) {
    console.error('Không thể kết nối MySQL:', error.message);

    await pool.end();
    process.exitCode = 1;
  }
}

startServer();