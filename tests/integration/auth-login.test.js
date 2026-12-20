import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import request from 'supertest';

import app from '../../src/app.js';
import pool from '../../src/config/db.js';
import { jwtConfig } from '../../src/config/jwt.js';

// Chặn chạy bộ test này vào database phát triển.
if (
  process.env.NODE_ENV !== 'test' ||
  process.env.DB_NAME !== 'electronics_inventory_test'
) {
  throw new Error(
    'Test tích hợp yêu cầu NODE_ENV=test và DB_NAME=electronics_inventory_test.',
  );
}

const suffix = randomUUID();
const adminEmail = `admin-${suffix}@example.com`;
const disabledEmail = `disabled-${suffix}@example.com`;
const password = 'Integration test password 2026!';
const createdIds = [];

async function createTestUser(email, active, passwordHash) {
  const [result] = await pool.execute(
    `INSERT INTO users
      (full_name, email, password_hash, role, active, created_at, updated_at)
     VALUES (?, ?, ?, 'ADMIN', ?, UTC_TIMESTAMP(), UTC_TIMESTAMP())`,
    ['Integration Test Admin', email, passwordHash, active],
  );

  createdIds.push(result.insertId);
  return result.insertId;
}

let adminId;

before(async () => {
  // Kiểm tra database mà kết nối thực tế đang sử dụng.
  const [rows] = await pool.query('SELECT DATABASE() AS database_name');

  assert.equal(
    rows[0].database_name,
    'electronics_inventory_test',
  );

  const passwordHash = await argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });

  adminId = await createTestUser(adminEmail, true, passwordHash);
  await createTestUser(disabledEmail, false, passwordHash);
});

after(async () => {
  try {
    // Chỉ xóa những tài khoản do lần chạy test này tạo.
    for (const id of createdIds) {
      await pool.execute('DELETE FROM users WHERE id = ?', [id]);
    }
  } finally {
    await pool.end();
  }
});

test('Đúng thông tin ADMIN → 200 và JWT hợp lệ', async () => {
  const response = await request(app)
    .post('/api/auth/login')
    .send({ email: adminEmail, password })
    .expect('Content-Type', /json/)
    .expect('Cache-Control', 'no-store')
    .expect(200);

  const data = response.body.data;

  assert.equal(data.tokenType, 'Bearer');
  assert.equal(data.expiresIn, 3600);

  assert.deepEqual(data.user, {
    id: adminId,
    fullName: 'Integration Test Admin',
    email: adminEmail,
    role: 'ADMIN',
  });

  // Xác minh token bằng thư viện, không chỉ đọc payload.
  const payload = jwt.verify(data.accessToken, jwtConfig.secret, {
    algorithms: [jwtConfig.algorithm],
  });

  assert.equal(payload.sub, String(adminId));
  assert.ok(Number.isInteger(payload.iat));
  assert.ok(Number.isInteger(payload.exp));
  assert.equal(payload.exp - payload.iat, 3600);

  assert.equal(data.user.password, undefined);
  assert.equal(data.user.password_hash, undefined);
  assert.equal(data.user.passwordHash, undefined);
});

const invalidCredentialsBody = {
  error: {
    code: 'INVALID_CREDENTIALS',
    message: 'Email hoặc mật khẩu không chính xác.',
  },
};

test('Sai mật khẩu → 401 INVALID_CREDENTIALS', async () => {
  const response = await request(app)
    .post('/api/auth/login')
    .send({
      email: adminEmail,
      password: 'Wrong password for integration test',
    })
    .expect(401);

  assert.deepEqual(response.body, invalidCredentialsBody);
});

test('Email không tồn tại → cùng lỗi với sai mật khẩu', async () => {
  const response = await request(app)
    .post('/api/auth/login')
    .send({
      email: `missing-${suffix}@example.com`,
      password,
    })
    .expect(401);

  assert.deepEqual(response.body, invalidCredentialsBody);
});

test('Thiếu email → 400 VALIDATION_ERROR', async () => {
  const response = await request(app)
    .post('/api/auth/login')
    .send({ password })
    .expect(400);

  assert.equal(response.body.error.code, 'VALIDATION_ERROR');
});

test('Tài khoản khóa, mật khẩu đúng → 403 ACCOUNT_DISABLED', async () => {
  const response = await request(app)
    .post('/api/auth/login')
    .send({ email: disabledEmail, password })
    .expect(403);

  assert.equal(response.body.error.code, 'ACCOUNT_DISABLED');
  assert.equal(response.body.data, undefined);
});

test('Tài khoản khóa, mật khẩu sai → 401 INVALID_CREDENTIALS', async () => {
  const response = await request(app)
    .post('/api/auth/login')
    .send({
      email: disabledEmail,
      password: 'Wrong password for integration test',
    })
    .expect(401);

  assert.deepEqual(response.body, invalidCredentialsBody);
});

test('JSON sai cú pháp → 400 INVALID_JSON', async () => {
  const response = await request(app)
    .post('/api/auth/login')
    .set('Content-Type', 'application/json')
    .send('{"email":')
    .expect(400);

  assert.equal(response.body.error.code, 'INVALID_JSON');
});