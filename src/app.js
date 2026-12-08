import express from 'express';
import { notFound } from './middlewares/not-found.js';
import { errorHandler } from './middlewares/error-handler.js';

const app = express();

app.get('/api/health', (req, res) => {
  return res.status(200).json({
    status: 'ok',
  });
});

// Đặt sau tất cả routes.
app.use(notFound);

// Middleware xử lý lỗi đặt cuối cùng.
app.use(errorHandler);

export default app;