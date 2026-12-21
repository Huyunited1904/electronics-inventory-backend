import { AppError } from '../../utils/app-error.js';

export function validateCreateCategory(req, res, next) {
  const body = req.body;
  const details = [];

  if (
    body === null ||
    typeof body !== 'object' ||
    Array.isArray(body)
  ) {
    return next(
      new AppError(
        400,
        'VALIDATION_ERROR',
        'Body phải là một đối tượng JSON.',
      ),
    );
  }

  for (const field of Object.keys(body)) {
    if (field !== 'name') {
      details.push({
        field,
        message: 'Trường không được hỗ trợ.',
      });
    }
  }

  const name =
    typeof body.name === 'string' ? body.name.trim() : '';

  if (!name || [...name].length > 100) {
    details.push({
      field: 'name',
      message: 'Tên danh mục phải có từ 1 đến 100 ký tự.',
    });
  }

  for (const field of Object.keys(req.query)) {
    details.push({
      field,
      message: 'API này không hỗ trợ query parameter.',
    });
  }

  if (details.length > 0) {
    return next(
      new AppError(
        400,
        'VALIDATION_ERROR',
        'Dữ liệu đầu vào không hợp lệ.',
        details,
      ),
    );
  }

  req.validatedBody = { name };

  return next();
}

export function validateListCategories(req, res, next) {
  const details = [];
  const allowedFields = ['page', 'pageSize'];

  for (const field of Object.keys(req.query)) {
    if (!allowedFields.includes(field)) {
      details.push({
        field,
        message: 'Query parameter không được hỗ trợ.',
      });
    }
  }

  function readPositiveInteger(field, defaultValue, maxValue) {
    const raw = req.query[field];

    if (raw === undefined) {
      return defaultValue;
    }

    if (typeof raw !== 'string' || !/^[0-9]+$/.test(raw)) {
      details.push({
        field,
        message: 'Phải là một số nguyên dương và chỉ được gửi một lần.',
      });

      return defaultValue;
    }

    const value = Number(raw);

    if (
      !Number.isSafeInteger(value) ||
      value < 1 ||
      value > maxValue
    ) {
      details.push({
        field,
        message: `Phải là số nguyên từ 1 đến ${maxValue}.`,
      });

      return defaultValue;
    }

    return value;
  }

  const page = readPositiveInteger(
    'page',
    1,
    Number.MAX_SAFE_INTEGER,
  );

  const pageSize = readPositiveInteger('pageSize', 20, 100);
  const offset = (page - 1) * pageSize;

  if (!Number.isSafeInteger(offset)) {
    details.push({
      field: 'page',
      message: 'Giá trị phân trang vượt giới hạn xử lý.',
    });
  }

  if (details.length > 0) {
    return next(
      new AppError(
        400,
        'VALIDATION_ERROR',
        'Dữ liệu đầu vào không hợp lệ.',
        details,
      ),
    );
  }

  req.validatedQuery = {
    page,
    pageSize,
    offset,
  };

  return next();
}