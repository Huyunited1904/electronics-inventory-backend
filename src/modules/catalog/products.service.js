import pool from '../../config/db.js';
import { AppError } from '../../utils/app-error.js';

import {
  findCategoryById,
  insertProduct,
  insertInitialInventory,
  findProductById,
  countProducts,
  findProducts,
} from './products.repository.js';

export async function createProduct(product) {
  const connection = await pool.getConnection();
  let transactionStarted = false;

  try {
    await connection.beginTransaction();
    transactionStarted = true;

    const category = await findCategoryById(
      connection,
      product.categoryId,
    );

    if (!category) {
      throw new AppError(
        404,
        'CATEGORY_NOT_FOUND',
        'Danh mục không tồn tại.',
      );
    }

    const productId = await insertProduct(connection, product);

    await insertInitialInventory(connection, productId);

    const createdProduct = await findProductById(
      connection,
      productId,
    );

    if (!createdProduct) {
      throw new Error('Không đọc được sản phẩm vừa tạo.');
    }

    const result = toProductResponse(createdProduct);

    await connection.commit();
    transactionStarted = false;

    return result;
  } catch (error) {
    if (transactionStarted) {
      try {
        await connection.rollback();
      } catch {
        console.error('Rollback giao dịch tạo sản phẩm thất bại.');
      }
    }

    if (
      error.code === 'ER_DUP_ENTRY' &&
      error.sqlMessage?.includes('uq_products_sku')
    ) {
      throw new AppError(
        409,
        'PRODUCT_SKU_ALREADY_EXISTS',
        'SKU đã được sử dụng.',
      );
    }

    if (
      error.code === 'ER_NO_REFERENCED_ROW_2' &&
      error.sqlMessage?.includes('fk_products_category')
    ) {
      throw new AppError(
        404,
        'CATEGORY_NOT_FOUND',
        'Danh mục không tồn tại.',
      );
    }

    throw error;
  } finally {
    connection.release();
  }
}

function toProductResponse(row) {
  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    categoryId: row.category_id,
    salePrice: row.sale_price,
    active: Boolean(row.active),
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export async function getProductById(productId) {
  const connection = await pool.getConnection();

  try {
    const product = await findProductById(connection, productId);

    if (!product) {
      throw new AppError(
        404,
        'PRODUCT_NOT_FOUND',
        'Sản phẩm không tồn tại.',
      );
    }

    return toProductResponse(product);
  } finally {
    connection.release();
  }
}

export async function listProducts(filters) {
  const connection = await pool.getConnection();
  let transactionStarted = false;

  try {
    await connection.query(
      'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ',
    );

    await connection.beginTransaction();
    transactionStarted = true;

    const totalItems = await countProducts(connection, filters);
    const products = await findProducts(connection, filters);

    const result = {
      data: products.map(toProductResponse),
      pagination: {
        page: filters.page,
        pageSize: filters.pageSize,
        totalItems,
        totalPages: Math.ceil(totalItems / filters.pageSize),
      },
    };

    await connection.commit();
    transactionStarted = false;

    return result;
  } catch (error) {
    if (transactionStarted) {
      try {
        await connection.rollback();
      } catch {
        console.error('Rollback truy vấn danh sách sản phẩm thất bại.');
      }
    }

    throw error;
  } finally {
    connection.release();
  }
}