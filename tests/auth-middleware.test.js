import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';

import { authenticate } from '../src/middlewares/authenticate.js';
import { requireAdmin } from '../src/middlewares/require-admin.js';
import { errorHandler } from '../src/middlewares/error-handler.js';

// Ứng dụng thử nghiệm cho middleware xác thực.
const authApp = express();

authApp.get('/protected', authenticate, (req, res) => {
  return res.json({ data: req.user });
});

authApp.use(errorHandler);

test('Không gửi token → 401 AUTH_REQUIRED', async () => {
  const response = await request(authApp)
    .get('/protected')
    .expect(401);

  assert.equal(response.body.error.code, 'AUTH_REQUIRED');
  assert.equal(response.headers['www-authenticate'], 'Bearer');
});

test('Token sai định dạng → 401 INVALID_TOKEN', async () => {
  const response = await request(authApp)
    .get('/protected')
    .set('Authorization', 'Bearer not-a-jwt')
    .expect(401);

  assert.equal(response.body.error.code, 'INVALID_TOKEN');
});

// Tạo ứng dụng riêng để kiểm tra phân quyền.
// User ở đây là dữ liệu giả do test cung cấp.
function createRoleTestApp(user) {
  const app = express();

  app.use((req, res, next) => {
    req.user = user;
    next();
  });

  app.get('/admin-only', requireAdmin, (req, res) => {
    return res.json({
      data: { message: 'Được phép truy cập.' },
    });
  });

  app.use(errorHandler);

  return app;
}

test('Chưa có danh tính → 401 AUTH_REQUIRED', async () => {
  const response = await request(createRoleTestApp(undefined))
    .get('/admin-only')
    .expect(401);

  assert.equal(response.body.error.code, 'AUTH_REQUIRED');
});

test('STAFF → 403 FORBIDDEN', async () => {
  const response = await request(
    createRoleTestApp({ id: 2, role: 'STAFF' }),
  )
    .get('/admin-only')
    .expect(403);

  assert.equal(response.body.error.code, 'FORBIDDEN');
});

test('ADMIN → được đi tiếp và nhận 200', async () => {
  const response = await request(
    createRoleTestApp({ id: 1, role: 'ADMIN' }),
  )
    .get('/admin-only')
    .expect(200);

  assert.deepEqual(response.body, {
    data: { message: 'Được phép truy cập.' },
  });
});