import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

import jwt from 'jsonwebtoken';
import request from 'supertest';

import app from '../../src/app.js';
import pool from '../../src/config/db.js';
import { jwtConfig } from '../../src/config/jwt.js';

if (
  process.env.NODE_ENV !== 'test'
  || process.env.DB_NAME !== 'electronics_inventory_test'
) {
  throw new Error(
    'Test yêu cầu NODE_ENV=test và DB_NAME=electronics_inventory_test.',
  );
}

const suffix = randomUUID();
const userIds = [];
const productIds = [];
const orderIds = [];

let categoryId;
let adminToken;
let staffToken;

function createToken(id) {
  return jwt.sign({}, jwtConfig.secret, {
    algorithm: jwtConfig.algorithm,
    subject: String(id),
    expiresIn: jwtConfig.expiresIn,
  });
}

async function createUser(role) {
  const [result] = await pool.execute(
    `INSERT INTO users
      (full_name, email, password_hash, role, active,
       created_at, updated_at)
     VALUES (?, ?, ?, ?, TRUE, UTC_TIMESTAMP(), UTC_TIMESTAMP())`,
    [
      `Sales Test ${role}`,
      `${role.toLowerCase()}-${suffix}@example.com`,
      'unused-password-hash',
      role,
    ],
  );

  userIds.push(result.insertId);
  return result.insertId;
}

async function createProduct(label, price) {
  const [result] = await pool.execute(
    `INSERT INTO products
      (sku, name, category_id, sale_price, active,
       created_at, updated_at)
     VALUES (?, ?, ?, ?, TRUE, UTC_TIMESTAMP(), UTC_TIMESTAMP())`,
    [
      `${label}-${suffix}`,
      `Sales Test ${label}`,
      categoryId,
      price,
    ],
  );

  const id = result.insertId;
  productIds.push(id);

  await pool.execute(
    `INSERT INTO inventory (product_id, quantity, updated_at)
     VALUES (?, 0, UTC_TIMESTAMP())`,
    [id],
  );

  return id;
}

async function setStock(productId, quantity) {
  await pool.execute(
    `UPDATE inventory
     SET quantity = ?, updated_at = UTC_TIMESTAMP()
     WHERE product_id = ?`,
    [quantity, productId],
  );
}

async function getStock(productId) {
  const [rows] = await pool.execute(
    'SELECT quantity FROM inventory WHERE product_id = ?',
    [productId],
  );

  return rows[0].quantity;
}

async function getOrderRow(orderId) {
  const [rows] = await pool.execute(
    `SELECT status, confirmed_by, confirmed_at
     FROM sales_orders
     WHERE id = ?`,
    [orderId],
  );

  return rows[0];
}

async function createOrder(token = adminToken) {
  const response = await request(app)
    .post('/api/sales-orders')
    .auth(token, { type: 'bearer' })
    .expect(201);

  const id = response.body.data.id;
  orderIds.push(id);

  return response;
}

// Không dùng async: trả thẳng Supertest để nối .expect().
function addItem(orderId, body, token = adminToken) {
  return request(app)
    .post(`/api/sales-orders/${orderId}/items`)
    .auth(token, { type: 'bearer' })
    .send(body);
}

function confirmOrder(orderId, token = adminToken) {
  return request(app)
    .post(`/api/sales-orders/${orderId}/confirm`)
    .auth(token, { type: 'bearer' });
}

let productA;
let productB;

before(async () => {
  const [rows] = await pool.query(
    'SELECT DATABASE() AS database_name',
  );

  assert.equal(
    rows[0].database_name,
    'electronics_inventory_test',
  );

  const adminId = await createUser('ADMIN');
  const staffId = await createUser('STAFF');

  adminToken = createToken(adminId);
  staffToken = createToken(staffId);

  const [category] = await pool.execute(
    'INSERT INTO categories (name) VALUES (?)',
    [`Sales Test ${suffix}`],
  );

  categoryId = category.insertId;

  productA = await createProduct('A', '125000.50');
  productB = await createProduct('B', '50000.00');
});

after(async () => {
  try {
    for (const id of orderIds) {
      await pool.execute(
        'DELETE FROM sales_order_items WHERE order_id = ?',
        [id],
      );

      await pool.execute(
        'DELETE FROM sales_orders WHERE id = ?',
        [id],
      );
    }

    for (const id of productIds) {
      await pool.execute(
        'DELETE FROM inventory WHERE product_id = ?',
        [id],
      );

      await pool.execute(
        'DELETE FROM products WHERE id = ?',
        [id],
      );
    }

    if (categoryId !== undefined) {
      await pool.execute(
        'DELETE FROM categories WHERE id = ?',
        [categoryId],
      );
    }

    for (const id of userIds) {
      await pool.execute(
        'DELETE FROM users WHERE id = ?',
        [id],
      );
    }
  } finally {
    await pool.end();
  }
});

test('Luồng bán hàng', async (t) => {
  await t.test('Không có token → 401', async () => {
    await request(app)
      .post('/api/sales-orders')
      .expect(401);
  });

  await t.test('Tạo đơn nháp, chưa thay đổi tồn', async () => {
    await setStock(productA, 10);

    const response = await createOrder();
    const order = response.body.data;

    assert.equal(order.status, 'DRAFT');
    assert.equal(order.itemCount, 0);
    assert.equal(order.totalAmount, '0.00');
    assert.deepEqual(order.items, []);
    assert.equal(order.confirmedBy, null);
    assert.equal(order.confirmedAt, null);

    assert.equal(
      response.headers.location,
      `/api/sales-orders/${order.id}`,
    );

    assert.equal(await getStock(productA), 10);
  });

  await t.test(
    'Thêm hàng lấy giá từ sản phẩm, GET đúng tổng, tồn chưa giảm',
    async () => {
      await setStock(productA, 10);

      const created = await createOrder();
      const orderId = created.body.data.id;

      const added = await addItem(orderId, {
        productId: productA,
        quantity: 3,
      }).expect(201);

      assert.equal(added.body.data.unitPrice, '125000.50');
      assert.equal(added.body.data.lineTotal, '375001.50');
      assert.equal(await getStock(productA), 10);

      const detail = await request(app)
        .get(`/api/sales-orders/${orderId}`)
        .auth(adminToken, { type: 'bearer' })
        .expect(200);

      assert.equal(detail.body.data.itemCount, 1);
      assert.equal(detail.body.data.totalAmount, '375001.50');
      assert.equal(detail.body.data.items[0].productId, productA);
      assert.equal(detail.body.data.items[0].quantity, 3);
    },
  );

  await t.test('Chặn client gửi giá và số lượng sai', async () => {
    const created = await createOrder();
    const orderId = created.body.data.id;

    for (const body of [
      { productId: productA, quantity: 1, unitPrice: '1.00' },
      { productId: productA, quantity: 0 },
      { productId: productA, quantity: -1 },
      { productId: productA, quantity: 1.5 },
      { productId: String(productA), quantity: 1 },
    ]) {
      await addItem(orderId, body).expect(400);
    }

    const [rows] = await pool.execute(
      `SELECT COUNT(*) AS total
       FROM sales_order_items
       WHERE order_id = ?`,
      [orderId],
    );

    assert.equal(Number(rows[0].total), 0);
  });

  await t.test('Thêm trùng sản phẩm → 409', async () => {
    const created = await createOrder();
    const orderId = created.body.data.id;

    await addItem(orderId, {
      productId: productA,
      quantity: 2,
    }).expect(201);

    const duplicate = await addItem(orderId, {
      productId: productA,
      quantity: 3,
    }).expect(409);

    assert.equal(
      duplicate.body.error.code,
      'SALES_ORDER_PRODUCT_ALREADY_EXISTS',
    );

    const [rows] = await pool.execute(
      `SELECT quantity FROM sales_order_items
       WHERE order_id = ? AND product_id = ?`,
      [orderId, productA],
    );

    assert.equal(rows.length, 1);
    assert.equal(rows[0].quantity, 2);
  });

  await t.test('STAFF chỉ thao tác đơn mình tạo', async () => {
    const adminOrder = await createOrder();
    const adminOrderId = adminOrder.body.data.id;

    await addItem(
      adminOrderId,
      { productId: productA, quantity: 1 },
      staffToken,
    ).expect(403);

    await confirmOrder(adminOrderId, staffToken).expect(403);

    await setStock(productA, 10);

    const staffOrder = await createOrder(staffToken);
    const staffOrderId = staffOrder.body.data.id;

    await addItem(
      staffOrderId,
      { productId: productA, quantity: 1 },
      staffToken,
    ).expect(201);

    await confirmOrder(staffOrderId, staffToken).expect(200);

    assert.equal(await getStock(productA), 9);
  });

  await t.test('Đơn rỗng không được xác nhận', async () => {
    const created = await createOrder();
    const orderId = created.body.data.id;

    const response = await confirmOrder(orderId).expect(409);

    assert.equal(response.body.error.code, 'SALES_ORDER_EMPTY');
    assert.equal((await getOrderRow(orderId)).status, 'DRAFT');
  });

  await t.test(
    'Một mặt hàng thiếu tồn → cả đơn giữ nguyên',
    async () => {
      await setStock(productA, 10);
      await setStock(productB, 1);

      const created = await createOrder();
      const orderId = created.body.data.id;

      await addItem(orderId, {
        productId: productA,
        quantity: 3,
      }).expect(201);

      await addItem(orderId, {
        productId: productB,
        quantity: 2,
      }).expect(201);

      const response = await confirmOrder(orderId).expect(409);

      assert.equal(
        response.body.error.code,
        'INSUFFICIENT_STOCK',
      );

      assert.equal(await getStock(productA), 10);
      assert.equal(await getStock(productB), 1);

      const order = await getOrderRow(orderId);
      assert.equal(order.status, 'DRAFT');
      assert.equal(order.confirmed_by, null);
      assert.equal(order.confirmed_at, null);
    },
  );

  await t.test(
    'Sản phẩm ngừng kinh doanh chặn thêm hàng và xác nhận',
    async () => {
      await setStock(productA, 10);
      await setStock(productB, 10);

      const created = await createOrder();
      const orderId = created.body.data.id;

      await addItem(orderId, {
        productId: productA,
        quantity: 2,
      }).expect(201);

      await addItem(orderId, {
        productId: productB,
        quantity: 2,
      }).expect(201);

      await pool.execute(
        'UPDATE products SET active = FALSE WHERE id = ?',
        [productB],
      );

      try {
        const another = await createOrder();

        const addResponse = await addItem(another.body.data.id, {
          productId: productB,
          quantity: 1,
        }).expect(409);

        assert.equal(
          addResponse.body.error.code,
          'PRODUCT_INACTIVE',
        );

        const confirmResponse = await confirmOrder(orderId)
          .expect(409);

        assert.equal(
          confirmResponse.body.error.code,
          'PRODUCT_INACTIVE',
        );

        assert.equal(await getStock(productA), 10);
        assert.equal(await getStock(productB), 10);
        assert.equal((await getOrderRow(orderId)).status, 'DRAFT');
      } finally {
        await pool.execute(
          'UPDATE products SET active = TRUE WHERE id = ?',
          [productB],
        );
      }
    },
  );

  await t.test(
    'Đổi giá sản phẩm không thay đổi giá đã lưu trên đơn',
    async () => {
      await setStock(productA, 10);

      const created = await createOrder();
      const orderId = created.body.data.id;

      await addItem(orderId, {
        productId: productA,
        quantity: 2,
      }).expect(201);

      await pool.execute(
        'UPDATE products SET sale_price = ? WHERE id = ?',
        ['999999.00', productA],
      );

      try {
        const response = await confirmOrder(orderId).expect(200);

        assert.equal(
          response.body.data.items[0].unitPrice,
          '125000.50',
        );
        assert.equal(response.body.data.totalAmount, '250001.00');
        assert.equal(await getStock(productA), 8);
      } finally {
        await pool.execute(
          'UPDATE products SET sale_price = ? WHERE id = ?',
          ['125000.50', productA],
        );
      }
    },
  );

  await t.test(
    'Hai request xác nhận cùng đơn → chỉ trừ tồn một lần',
    async () => {
      await setStock(productA, 10);

      const created = await createOrder();
      const orderId = created.body.data.id;

      await addItem(orderId, {
        productId: productA,
        quantity: 3,
      }).expect(201);

      const responses = await Promise.all([
        confirmOrder(orderId),
        confirmOrder(orderId),
      ]);

      assert.deepEqual(
        responses.map((response) => response.status)
          .sort((a, b) => a - b),
        [200, 409],
      );

      const rejected = responses.find(
        (response) => response.status === 409,
      );

      assert.equal(
        rejected.body.error.code,
        'SALES_ORDER_ALREADY_CONFIRMED',
      );

      assert.equal(await getStock(productA), 7);

      const order = await getOrderRow(orderId);
      assert.equal(order.status, 'CONFIRMED');
      assert.ok(order.confirmed_by);
      assert.ok(order.confirmed_at);

      await confirmOrder(orderId).expect(409);

      await addItem(orderId, {
        productId: productB,
        quantity: 1,
      }).expect(409);

      assert.equal(await getStock(productA), 7);
    },
  );

  await t.test(
    'Hai đơn tranh cùng tồn → không bán vượt tồn',
    async () => {
      await setStock(productA, 5);

      const first = await createOrder();
      const second = await createOrder();

      const firstId = first.body.data.id;
      const secondId = second.body.data.id;

      await addItem(firstId, {
        productId: productA,
        quantity: 4,
      }).expect(201);

      await addItem(secondId, {
        productId: productA,
        quantity: 4,
      }).expect(201);

      const responses = await Promise.all([
        confirmOrder(firstId),
        confirmOrder(secondId),
      ]);

      assert.deepEqual(
        responses.map((response) => response.status)
          .sort((a, b) => a - b),
        [200, 409],
      );

      const rejected = responses.find(
        (response) => response.status === 409,
      );

      assert.equal(
        rejected.body.error.code,
        'INSUFFICIENT_STOCK',
      );

      assert.equal(await getStock(productA), 1);

      const statuses = await Promise.all(
        [firstId, secondId].map(async (id) => {
          const order = await getOrderRow(id);
          return order.status;
        }),
      );

      assert.deepEqual(
        statuses.sort(),
        ['CONFIRMED', 'DRAFT'],
      );
    },
  );
});