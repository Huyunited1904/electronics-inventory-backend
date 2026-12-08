import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';

import app from '../src/app.js';
import { errorHandler } from '../src/middlewares/error-handler.js';

test('GET /api/health trả 200 và trạng thái ok', async () => {
  const response = await request(app)
    .get('/api/health')
    .expect('Content-Type', /json/)
    .expect(200);

  assert.deepEqual(response.body, {
    status: 'ok',
  });
});

test('Đường dẫn không tồn tại trả 404 dạng JSON', async () => {
  const response = await request(app)
    .get('/api/does-not-exist')
    .expect('Content-Type', /json/)
    .expect(404);

  assert.deepEqual(response.body, {
    error: {
      code: 'NOT_FOUND',
      message: 'API không tồn tại.',
    },
  });
});

test('Lỗi bất ngờ trả 500 và không lộ chi tiết nội bộ', async (t) => {
  // Tạm chặn log của lỗi cố ý tạo trong test.
  // Node tự khôi phục console.error khi test kết thúc.
  t.mock.method(console, 'error', () => {});

  // Ứng dụng riêng chỉ dùng trong test.
  const testApp = express();

  testApp.get('/test-error', () => {
    throw new Error('Chi tiết nội bộ không được gửi cho client');
  });

  testApp.use(errorHandler);

  const response = await request(testApp)
    .get('/test-error')
    .expect('Content-Type', /json/)
    .expect(500);

  assert.deepEqual(response.body, {
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Đã xảy ra lỗi hệ thống.',
    },
  });
});