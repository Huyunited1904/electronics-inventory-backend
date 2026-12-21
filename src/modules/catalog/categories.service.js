import { AppError } from '../../utils/app-error.js';
import {
  insertCategory,
  countCategories,
  findCategories,
} from './categories.repository.js';
import pool from '../../config/db.js';
export async function createCategory(name) {
  try {
    return await insertCategory(name);
  } catch (error) {
    if (
      error.code === 'ER_DUP_ENTRY' &&
      error.sqlMessage?.includes('uq_categories_name')
    ) {
      throw new AppError(
        409,
        'CATEGORY_NAME_ALREADY_EXISTS',
        'Tên danh mục đã tồn tại.',
      );
    }

    throw error;
  }
}


export async function listCategories({ page, pageSize, offset }) {
  const connection = await pool.getConnection();

  try {
    await connection.query(
      'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ',
    );

    await connection.beginTransaction();

    const totalItems = await countCategories(connection);
    const categories = await findCategories(
      connection,
      pageSize,
      offset,
    );

    await connection.commit();

    return {
      data: categories,
      pagination: {
        page,
        pageSize,
        totalItems,
        totalPages: Math.ceil(totalItems / pageSize),
      },
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}