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
  throw new Error(
    'Purchasing test chỉ được chạy trên electronics_inventory_test.',
  );
}

const suffix = randomUUID();

const userIds = [];
const productIds = [];
const receiptIds = [];

let supplierId;
let categoryId;
let adminToken;
let staffToken;

// Trả đối tượng Supertest, không dùng async.
function authorized(httpRequest, token = adminToken) {
  return httpRequest.set('Authorization', `Bearer ${token}`);
}

function signToken(id) {
  return jwt.sign({}, jwtConfig.secret, {
    algorithm: jwtConfig.algorithm,
    subject: String(id),
    expiresIn: jwtConfig.expiresIn,
  });
}

// Helper này hoàn tất request và trả dữ liệu phiếu.
async function makeReceipt() {
  const response = await authorized(
    request(app).post('/api/stock-receipts'),
  )
    .send({ supplierId })
    .expect(201);

  const receipt = response.body.data;
  receiptIds.push(receipt.id);

  return receipt;
}

// Trả đối tượng Supertest để bên gọi nối .expect().
// Không khai báo async ở đây.
function addItem(receiptId, productId, quantity = 10) {
  return authorized(
    request(app).post(`/api/stock-receipts/${receiptId}/items`),
  ).send({
    productId,
    quantity,
    unitCost: '200000.00',
  });
}

function confirm(receiptId, token = adminToken) {
  return authorized(
    request(app).post(`/api/stock-receipts/${receiptId}/confirm`),
    token,
  );
}

async function readStock(productId) {
  const [rows] = await pool.execute(
    'SELECT quantity FROM inventory WHERE product_id = ?',
    [productId],
  );

  assert.equal(rows.length, 1);
  return rows[0].quantity;
}

before(async () => {
  const [rows] = await pool.query(
    'SELECT DATABASE() AS database_name',
  );

  assert.equal(
    rows[0].database_name,
    'electronics_inventory_test',
  );

  const passwordHash = await argon2.hash(
    'Purchasing integration password!',
    {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    },
  );

  for (const role of ['ADMIN', 'STAFF']) {
    const [result] = await pool.execute(
      `INSERT INTO users
        (full_name, email, password_hash, role, active,
         created_at, updated_at)
       VALUES (?, ?, ?, ?, TRUE, UTC_TIMESTAMP(), UTC_TIMESTAMP())`,
      [
        `Purchasing Test ${role}`,
        `${role.toLowerCase()}-${suffix}@example.com`,
        passwordHash,
        role,
      ],
    );

    userIds.push(result.insertId);
  }

  adminToken = signToken(userIds[0]);
  staffToken = signToken(userIds[1]);

  const [supplier] = await pool.execute(
    `INSERT INTO suppliers (name, created_at, updated_at)
     VALUES (?, UTC_TIMESTAMP(), UTC_TIMESTAMP())`,
    [`Supplier-${suffix}`],
  );

  supplierId = supplier.insertId;

  const [category] = await pool.execute(
    'INSERT INTO categories (name) VALUES (?)',
    [`Purchasing-${suffix}`],
  );

  categoryId = category.insertId;

  for (const prefix of ['A', 'B']) {
    const [product] = await pool.execute(
      `INSERT INTO products
        (sku, name, category_id, sale_price, active,
         created_at, updated_at)
       VALUES (?, ?, ?, '350000.00', TRUE,
               UTC_TIMESTAMP(), UTC_TIMESTAMP())`,
      [
        `${prefix}-${suffix}`,
        'Purchasing Test Product',
        categoryId,
      ],
    );

    productIds.push(product.insertId);

    await pool.execute(
      `INSERT INTO inventory (product_id, quantity, updated_at)
       VALUES (?, 0, UTC_TIMESTAMP())`,
      [product.insertId],
    );
  }
});

after(async () => {
  try {
    // Xóa dữ liệu con trước để không vi phạm khóa ngoại.
    for (const receiptId of receiptIds) {
      await pool.execute(
        'DELETE FROM stock_receipt_items WHERE receipt_id = ?',
        [receiptId],
      );

      await pool.execute(
        'DELETE FROM stock_receipts WHERE id = ?',
        [receiptId],
      );
    }

    for (const productId of productIds) {
      await pool.execute(
        'DELETE FROM inventory WHERE product_id = ?',
        [productId],
      );

      await pool.execute(
        'DELETE FROM products WHERE id = ?',
        [productId],
      );
    }

    if (categoryId !== undefined) {
      await pool.execute(
        'DELETE FROM categories WHERE id = ?',
        [categoryId],
      );
    }

    if (supplierId !== undefined) {
      await pool.execute(
        'DELETE FROM suppliers WHERE id = ?',
        [supplierId],
      );
    }

    for (const userId of userIds) {
      await pool.execute(
        'DELETE FROM users WHERE id = ?',
        [userId],
      );
    }
  } finally {
    await pool.end();
  }
});

test('Nhập hàng: luồng chính và điều kiện bảo vệ', async (t) => {
  await t.test('Tạo phiếu nháp không thay đổi tồn kho', async () => {
    const stockBefore = await readStock(productIds[0]);
    const receipt = await makeReceipt();

    assert.equal(receipt.status, 'DRAFT');
    assert.equal(receipt.supplierId, supplierId);
    assert.equal(receipt.createdBy, userIds[0]);
    assert.equal(receipt.confirmedBy, null);
    assert.equal(receipt.confirmedAt, null);
    assert.equal(receipt.itemCount, 0);
    assert.equal(receipt.totalAmount, '0.00');
    assert.deepEqual(receipt.items, []);

    assert.equal(await readStock(productIds[0]), stockBefore);
  });

  await t.test('Thêm mặt hàng chưa làm tăng tồn kho', async () => {
    const receipt = await makeReceipt();
    const stockBefore = await readStock(productIds[0]);

    const response = await addItem(receipt.id, productIds[0], 10)
      .expect(201);

    assert.equal(response.body.data.productId, productIds[0]);
    assert.equal(response.body.data.quantity, 10);
    assert.equal(response.body.data.unitCost, '200000.00');
    assert.equal(response.body.data.lineTotal, '2000000.00');

    assert.equal(await readStock(productIds[0]), stockBefore);
  });

  await t.test('Thêm trùng sản phẩm bị từ chối', async () => {
    const receipt = await makeReceipt();

    await addItem(receipt.id, productIds[0], 10).expect(201);

    const response = await addItem(receipt.id, productIds[0], 5)
      .expect(409);

    assert.equal(
      response.body.error.code,
      'STOCK_RECEIPT_PRODUCT_ALREADY_EXISTS',
    );

    const [rows] = await pool.execute(
      `SELECT quantity
       FROM stock_receipt_items
       WHERE receipt_id = ? AND product_id = ?`,
      [receipt.id, productIds[0]],
    );

    assert.equal(rows.length, 1);
    assert.equal(rows[0].quantity, 10);
  });

  await t.test('GET phiếu trả đúng mặt hàng và tổng tiền', async () => {
    const receipt = await makeReceipt();

    await addItem(receipt.id, productIds[0], 10).expect(201);

    const response = await authorized(
      request(app).get(`/api/stock-receipts/${receipt.id}`),
    ).expect(200);

    const data = response.body.data;

    assert.equal(data.id, receipt.id);
    assert.equal(data.status, 'DRAFT');
    assert.equal(data.itemCount, 1);
    assert.equal(data.totalAmount, '2000000.00');
    assert.equal(data.items.length, 1);
    assert.equal(data.items[0].productId, productIds[0]);
    assert.equal(data.items[0].quantity, 10);
  });

  await t.test('STAFF không được xác nhận phiếu người khác', async () => {
    const receipt = await makeReceipt();

    await addItem(receipt.id, productIds[0], 10).expect(201);
    const stockBefore = await readStock(productIds[0]);

    const response = await confirm(receipt.id, staffToken)
      .expect(403);

    assert.equal(response.body.error.code, 'FORBIDDEN');
    assert.equal(await readStock(productIds[0]), stockBefore);

    const [rows] = await pool.execute(
      'SELECT status FROM stock_receipts WHERE id = ?',
      [receipt.id],
    );

    assert.equal(rows[0].status, 'DRAFT');
  });

  await t.test('Phiếu rỗng không được xác nhận', async () => {
    const receipt = await makeReceipt();

    const response = await confirm(receipt.id).expect(409);

    assert.equal(
      response.body.error.code,
      'STOCK_RECEIPT_EMPTY',
    );
  });

  await t.test('Sản phẩm ngừng kinh doanh chặn toàn bộ phiếu', async () => {
    const receipt = await makeReceipt();

    await addItem(receipt.id, productIds[0], 2).expect(201);
    await addItem(receipt.id, productIds[1], 3).expect(201);

    const firstStockBefore = await readStock(productIds[0]);
    const secondStockBefore = await readStock(productIds[1]);

    await pool.execute(
      'UPDATE products SET active = FALSE WHERE id = ?',
      [productIds[1]],
    );

    try {
      const response = await confirm(receipt.id).expect(409);

      assert.equal(response.body.error.code, 'PRODUCT_INACTIVE');

      assert.equal(
        await readStock(productIds[0]),
        firstStockBefore,
      );

      assert.equal(
        await readStock(productIds[1]),
        secondStockBefore,
      );

      const [rows] = await pool.execute(
        `SELECT status, confirmed_by, confirmed_at
         FROM stock_receipts
         WHERE id = ?`,
        [receipt.id],
      );

      assert.equal(rows[0].status, 'DRAFT');
      assert.equal(rows[0].confirmed_by, null);
      assert.equal(rows[0].confirmed_at, null);
    } finally {
      // Chỉ khôi phục dữ liệu fixture của test.
      await pool.execute(
        'UPDATE products SET active = TRUE WHERE id = ?',
        [productIds[1]],
      );
    }
  });

  await t.test('Hai xác nhận đồng thời chỉ tăng tồn một lần', async () => {
    const receipt = await makeReceipt();

    await addItem(receipt.id, productIds[0], 10).expect(201);
    const stockBefore = await readStock(productIds[0]);

    const responses = await Promise.all([
      confirm(receipt.id),
      confirm(receipt.id),
    ]);

    const statuses = responses
      .map((response) => response.status)
      .sort((a, b) => a - b);

    assert.deepEqual(statuses, [200, 409]);

    const rejected = responses.find(
      (response) => response.status === 409,
    );

    assert.equal(
      rejected.body.error.code,
      'STOCK_RECEIPT_ALREADY_CONFIRMED',
    );

    assert.equal(
      await readStock(productIds[0]),
      stockBefore + 10,
    );

    const response = await authorized(
      request(app).get(`/api/stock-receipts/${receipt.id}`),
    ).expect(200);

    assert.equal(response.body.data.status, 'CONFIRMED');
    assert.equal(response.body.data.confirmedBy, userIds[0]);
    assert.ok(response.body.data.confirmedAt);

    // Gửi lại sau khi đã xác nhận vẫn không được cộng tồn.
    const repeated = await confirm(receipt.id).expect(409);

    assert.equal(
      repeated.body.error.code,
      'STOCK_RECEIPT_ALREADY_CONFIRMED',
    );

    assert.equal(
      await readStock(productIds[0]),
      stockBefore + 10,
    );
  });
});