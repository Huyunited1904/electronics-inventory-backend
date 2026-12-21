import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import request from 'supertest';

import app from '../../src/app.js';
import pool from '../../src/config/db.js';
import { jwtConfig } from '../../src/config/jwt.js';

if (
  process.env.NODE_ENV !== 'test' ||
  process.env.DB_NAME !== 'electronics_inventory_test'
) {
  throw new Error('Catalog test chỉ được chạy trên database test.');
}

const suffix = randomUUID();
const categoryName = `Catalog-${suffix}`;
const secondCategoryName = `Other-${suffix}`;
const sku = `TEST-${suffix}`.toUpperCase();
const secondSku = `ALT-${suffix}`.toUpperCase();

const createdUserIds = [];
const createdCategoryIds = [];
const createdProductIds = [];

let adminToken;
let staffToken;
let categoryId;
let secondCategoryId;
let productId;
let secondProductId;

function signToken(id) {
  return jwt.sign({}, jwtConfig.secret, {
    algorithm: jwtConfig.algorithm,
    subject: String(id),
    expiresIn: jwtConfig.expiresIn,
  });
}

function withToken(httpRequest, token = adminToken) {
  return httpRequest.set('Authorization', `Bearer ${token}`);
}

async function createUser(role, passwordHash) {
  const [result] = await pool.execute(
    `INSERT INTO users
      (full_name, email, password_hash, role, active, created_at, updated_at)
     VALUES (?, ?, ?, ?, TRUE, UTC_TIMESTAMP(), UTC_TIMESTAMP())`,
    [
      `Catalog Test ${role}`,
      `${role.toLowerCase()}-${suffix}@example.com`,
      passwordHash,
      role,
    ],
  );

  createdUserIds.push(result.insertId);
  return result.insertId;
}

async function createFixtureCategory(name) {
  const [result] = await pool.execute(
    'INSERT INTO categories (name) VALUES (?)',
    [name],
  );

  createdCategoryIds.push(result.insertId);
  return result.insertId;
}

before(async () => {
  const [rows] = await pool.query('SELECT DATABASE() AS database_name');

  assert.equal(
    rows[0].database_name,
    'electronics_inventory_test',
  );

  const hash = await argon2.hash('Catalog integration password!', {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });

  adminToken = signToken(await createUser('ADMIN', hash));
  staffToken = signToken(await createUser('STAFF', hash));

  categoryId = await createFixtureCategory(categoryName);
  secondCategoryId = await createFixtureCategory(secondCategoryName);
});

after(async () => {
  try {
    // Tìm thêm sản phẩm theo SKU riêng của lần chạy để dọn được
    // cả trường hợp API ghi dữ liệu nhưng response không như mong đợi.
    const [products] = await pool.execute(
      'SELECT id FROM products WHERE sku IN (?, ?)',
      [sku, secondSku],
    );

    const productIds = new Set([
      ...createdProductIds,
      ...products.map((product) => product.id),
    ]);

    for (const id of productIds) {
      await pool.execute(
        'DELETE FROM inventory WHERE product_id = ?',
        [id],
      );
      await pool.execute('DELETE FROM products WHERE id = ?', [id]);
    }

    const [categories] = await pool.execute(
      'SELECT id FROM categories WHERE name = ?',
      [`New-${suffix}`],
    );

    const categoryIds = new Set([
      ...createdCategoryIds,
      ...categories.map((category) => category.id),
    ]);

    for (const id of categoryIds) {
      await pool.execute('DELETE FROM categories WHERE id = ?', [id]);
    }

    for (const id of createdUserIds) {
      await pool.execute('DELETE FROM users WHERE id = ?', [id]);
    }
  } finally {
    await pool.end();
  }
});

test('Không có JWT → không được tạo danh mục', async () => {
  const response = await request(app)
    .post('/api/categories')
    .send({ name: `New-${suffix}` })
    .expect(401);

  assert.equal(response.body.error.code, 'AUTH_REQUIRED');
});

test('STAFF không được tạo danh mục hoặc sản phẩm', async () => {
  const categoryResponse = await withToken(
    request(app).post('/api/categories'),
    staffToken,
  )
    .send({ name: `New-${suffix}` })
    .expect(403);

  assert.equal(categoryResponse.body.error.code, 'FORBIDDEN');

  const productResponse = await withToken(
    request(app).post('/api/products'),
    staffToken,
  )
    .send({
      sku,
      name: 'Unauthorized product',
      categoryId,
      salePrice: '100.00',
    })
    .expect(403);

  assert.equal(productResponse.body.error.code, 'FORBIDDEN');

  const [rows] = await pool.execute(
    'SELECT id FROM products WHERE sku = ?',
    [sku],
  );

  assert.equal(rows.length, 0);
});

test('ADMIN tạo danh mục, tên được trim và có Location', async () => {
  const response = await withToken(
    request(app).post('/api/categories'),
  )
    .send({ name: `  New-${suffix}  ` })
    .expect(201);

  createdCategoryIds.push(response.body.data.id);

  assert.equal(response.body.data.name, `New-${suffix}`);
  assert.equal(
    response.headers.location,
    `/api/categories/${response.body.data.id}`,
  );
});

test('Danh mục trùng khác hoa/thường và khoảng trắng → 409', async () => {
  const response = await withToken(
    request(app).post('/api/categories'),
  )
    .send({ name: `  ${categoryName.toUpperCase()}  ` })
    .expect(409);

  assert.equal(
    response.body.error.code,
    'CATEGORY_NAME_ALREADY_EXISTS',
  );
});

test('Danh mục rỗng hoặc chứa trường thừa → 400', async () => {
  for (const body of [{ name: '   ' }, { name: 'Laptop', id: 123 }]) {
    const response = await withToken(
      request(app).post('/api/categories'),
    )
      .send(body)
      .expect(400);

    assert.equal(response.body.error.code, 'VALIDATION_ERROR');
  }
});

test('ADMIN tạo sản phẩm và đúng một dòng tồn bằng 0', async () => {
  const response = await withToken(
    request(app).post('/api/products'),
  )
    .send({
      sku: ` ${sku.toLowerCase()} `,
      name: '  Catalog Test Mouse  ',
      categoryId,
      salePrice: '350000.5',
    })
    .expect(201);

  const product = response.body.data;
  productId = product.id;
  createdProductIds.push(productId);

  assert.equal(product.sku, sku);
  assert.equal(product.name, 'Catalog Test Mouse');
  assert.equal(product.categoryId, categoryId);
  assert.equal(product.salePrice, '350000.50');
  assert.equal(product.active, true);
  assert.equal(
    response.headers.location,
    `/api/products/${productId}`,
  );

  assert.ok(product.createdAt.endsWith('Z'));
  assert.ok(product.updatedAt.endsWith('Z'));

  const [inventory] = await pool.execute(
    'SELECT product_id, quantity FROM inventory WHERE product_id = ?',
    [productId],
  );

  assert.deepEqual(inventory, [
    { product_id: productId, quantity: 0 },
  ]);
});

test('SKU trùng → 409 và không tạo thêm sản phẩm', async () => {
  const response = await withToken(
    request(app).post('/api/products'),
  )
    .send({
      sku: sku.toLowerCase(),
      name: 'Duplicate product',
      categoryId,
      salePrice: '100.00',
    })
    .expect(409);

  assert.equal(
    response.body.error.code,
    'PRODUCT_SKU_ALREADY_EXISTS',
  );

  const [rows] = await pool.execute(
    'SELECT id FROM products WHERE sku = ?',
    [sku],
  );

  assert.equal(rows.length, 1);
});

test('Danh mục không tồn tại → 404, không lưu sản phẩm', async () => {
  // Tạo rồi xóa một danh mục riêng để có ID chắc chắn không tồn tại.
  const temporaryId = await createFixtureCategory(`Temp-${suffix}`);

  await pool.execute('DELETE FROM categories WHERE id = ?', [
    temporaryId,
  ]);

  const response = await withToken(
    request(app).post('/api/products'),
  )
    .send({
      sku: secondSku,
      name: 'Invalid category product',
      categoryId: temporaryId,
      salePrice: '100.00',
    })
    .expect(404);

  assert.equal(response.body.error.code, 'CATEGORY_NOT_FOUND');

  const [rows] = await pool.execute(
    'SELECT id FROM products WHERE sku = ?',
    [secondSku],
  );

  assert.equal(rows.length, 0);
});

test('Giá sai hoặc truyền quantity → 400', async () => {
  const base = {
    sku: secondSku,
    name: 'Validation product',
    categoryId,
    salePrice: '100.00',
  };

  const invalidBodies = [
    { ...base, salePrice: 100 },
    { ...base, salePrice: '-1.00' },
    { ...base, salePrice: '100.001' },
    { ...base, quantity: 10 },
  ];

  for (const body of invalidBodies) {
    const response = await withToken(
      request(app).post('/api/products'),
    )
      .send(body)
      .expect(400);

    assert.equal(response.body.error.code, 'VALIDATION_ERROR');
  }
});

test('STAFF xem chi tiết sản phẩm qua JWT hợp lệ', async () => {
  const response = await withToken(
    request(app).get(`/api/products/${productId}`),
    staffToken,
  ).expect(200);

  assert.equal(response.body.data.id, productId);
  assert.equal(response.body.data.sku, sku);
  assert.equal(response.body.data.salePrice, '350000.50');
});

test('GET sản phẩm có ID sai định dạng → 400', async () => {
  const response = await withToken(
    request(app).get('/api/products/abc'),
  ).expect(400);

  assert.equal(response.body.error.code, 'VALIDATION_ERROR');
});

test('GET lọc theo danh mục, trạng thái và từ khóa', async () => {
  // Sản phẩm đối chứng nằm ở danh mục khác.
  const created = await withToken(
    request(app).post('/api/products'),
  )
    .send({
      sku: secondSku,
      name: 'Catalog Test Keyboard',
      categoryId: secondCategoryId,
      salePrice: '500000.00',
    })
    .expect(201);

  secondProductId = created.body.data.id;
  createdProductIds.push(secondProductId);

  const response = await withToken(
    request(app).get('/api/products'),
    staffToken,
  )
    .query({
      categoryId,
      active: 'true',
      q: sku,
      page: 1,
      pageSize: 20,
    })
    .expect(200);

  assert.deepEqual(
    response.body.data.map((product) => product.id),
    [productId],
  );

  assert.deepEqual(response.body.pagination, {
    page: 1,
    pageSize: 20,
    totalItems: 1,
    totalPages: 1,
  });
});

test('GET danh mục hỗ trợ STAFF và phân trang', async () => {
  const response = await withToken(
    request(app).get('/api/categories'),
    staffToken,
  )
    .query({ page: 1, pageSize: 1 })
    .expect(200);

  assert.equal(response.body.data.length, 1);
  assert.equal(response.body.pagination.pageSize, 1);
  assert.ok(response.body.pagination.totalItems >= 3);
});

test('pageSize vượt giới hạn hoặc query lạ → 400', async () => {
  for (const query of [{ pageSize: 101 }, { unknown: 'value' }]) {
    const response = await withToken(
      request(app).get('/api/products'),
    )
      .query(query)
      .expect(400);

    assert.equal(response.body.error.code, 'VALIDATION_ERROR');
  }
});