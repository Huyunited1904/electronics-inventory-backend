import pool from '../../config/db.js';
import { AppError } from '../../utils/app-error.js';

import {
  insertSupplier,
  findSupplierById,
  countSuppliers,
  findSuppliers,
} from './suppliers.repository.js';

function toResponse(row) {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    email: row.email,
    address: row.address,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

async function inTransaction(work) {
  const connection = await pool.getConnection();
  let started = false;

  try {
    await connection.query(
      'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ',
    );
    await connection.beginTransaction();
    started = true;

    const result = await work(connection);

    await connection.commit();
    started = false;

    return result;
  } catch (error) {
    if (started) {
      try {
        await connection.rollback();
      } catch {
        console.error('Rollback thao tác nhà cung cấp thất bại.');
      }
    }

    throw error;
  } finally {
    connection.release();
  }
}

export async function createSupplier(supplier) {
  return inTransaction(async (connection) => {
    const id = await insertSupplier(connection, supplier);
    const created = await findSupplierById(id, connection);

    if (!created) {
      throw new Error('Không đọc được nhà cung cấp vừa tạo.');
    }

    return toResponse(created);
  });
}

export async function getSupplier(id) {
  const supplier = await findSupplierById(id);

  if (!supplier) {
    throw new AppError(
      404,
      'SUPPLIER_NOT_FOUND',
      'Nhà cung cấp không tồn tại.',
    );
  }

  return toResponse(supplier);
}

export async function listSuppliers(filters) {
  return inTransaction(async (connection) => {
    const totalItems = await countSuppliers(connection, filters.q);
    const suppliers = await findSuppliers(connection, filters);

    return {
      data: suppliers.map(toResponse),
      pagination: {
        page: filters.page,
        pageSize: filters.pageSize,
        totalItems,
        totalPages: Math.ceil(totalItems / filters.pageSize),
      },
    };
  });
}