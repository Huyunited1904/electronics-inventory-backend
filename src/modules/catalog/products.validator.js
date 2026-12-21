import { AppError } from '../../utils/app-error.js';

export function validateCreateProduct(req, res, next) {
  const body = req.body;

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

  const details = [];
  const allowedFields = ['sku', 'name', 'categoryId', 'salePrice'];

  for (const field of Object.keys(body)) {
    if (!allowedFields.includes(field)) {
      details.push({
        field,
        message: 'Trường không được hỗ trợ.',
      });
    }
  }

  for (const field of Object.keys(req.query)) {
    details.push({
      field,
      message: 'API này không hỗ trợ query parameter.',
    });
  }

  const sku =
    typeof body.sku === 'string'
      ? body.sku.trim().toUpperCase()
      : '';

  const name =
    typeof body.name === 'string' ? body.name.trim() : '';

  if (!sku || [...sku].length > 50) {
    details.push({
      field: 'sku',
      message: 'SKU phải có từ 1 đến 50 ký tự sau chuẩn hóa.',
    });
  }

  if (!name || [...name].length > 255) {
    details.push({
      field: 'name',
      message: 'Tên sản phẩm phải có từ 1 đến 255 ký tự.',
    });
  }

  if (
    !Number.isInteger(body.categoryId) ||
    body.categoryId < 1 ||
    body.categoryId > 2147483647
  ) {
    details.push({
      field: 'categoryId',
      message: 'ID danh mục phải là số nguyên từ 1 đến 2147483647.',
    });
  }

  const priceIsValid =
    typeof body.salePrice === 'string' &&
    /^[0-9]{1,13}(\.[0-9]{1,2})?$/.test(body.salePrice);

  let salePrice;

  if (!priceIsValid) {
    details.push({
      field: 'salePrice',
      message:
        'Giá bán phải là chuỗi thập phân không âm, tối đa 13 chữ số phần nguyên và 2 chữ số thập phân.',
    });
  } else {
    const [integerPart, fractionPart = ''] = body.salePrice.split('.');

    const normalizedInteger = integerPart.replace(/^0+(?=\d)/, '');

    salePrice = `${normalizedInteger}.${fractionPart.padEnd(2, '0')}`;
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

  req.validatedBody = {
    sku,
    name,
    categoryId: body.categoryId,
    salePrice,
  };

  return next();
}

function parsePositiveInteger(raw, field, max, details) {
  if (
    typeof raw !== 'string' ||
    !/^[0-9]+$/.test(raw) ||
    !Number.isSafeInteger(Number(raw)) ||
    Number(raw) < 1 ||
    Number(raw) > max
  ) {
    details.push({
      field,
      message: `Phải là số nguyên từ 1 đến ${max}, chỉ gửi một lần.`,
    });

    return undefined;
  }

  return Number(raw);
}

function finishValidation(details, next) {
  if (details.length > 0) {
    next(
      new AppError(
        400,
        'VALIDATION_ERROR',
        'Dữ liệu đầu vào không hợp lệ.',
        details,
      ),
    );

    return false;
  }

  return true;
}

export function validateProductId(req, res, next) {
  const details = [];

  const id = parsePositiveInteger(
    req.params.id,
    'id',
    2147483647,
    details,
  );

  for (const field of Object.keys(req.query)) {
    details.push({
      field,
      message: 'API chi tiết không hỗ trợ query parameter.',
    });
  }

  if (!finishValidation(details, next)) {
    return;
  }

  req.validatedParams = { id };
  return next();
}

export function validateListProducts(req, res, next) {
  const details = [];
  const allowedFields = ['page', 'pageSize', 'q', 'categoryId', 'active'];

  for (const field of Object.keys(req.query)) {
    if (!allowedFields.includes(field)) {
      details.push({
        field,
        message: 'Query parameter không được hỗ trợ.',
      });
    }
  }

  const page = req.query.page === undefined
    ? 1
    : parsePositiveInteger(
        req.query.page,
        'page',
        Number.MAX_SAFE_INTEGER,
        details,
      );

  const pageSize = req.query.pageSize === undefined
    ? 20
    : parsePositiveInteger(
        req.query.pageSize,
        'pageSize',
        100,
        details,
      );

  let categoryId;
  let q;
  let active;

  if (req.query.categoryId !== undefined) {
    categoryId = parsePositiveInteger(
      req.query.categoryId,
      'categoryId',
      2147483647,
      details,
    );
  }

  if (req.query.q !== undefined) {
    if (
      typeof req.query.q !== 'string' ||
      !req.query.q.trim() ||
      [...req.query.q.trim()].length > 255
    ) {
      details.push({
        field: 'q',
        message: 'Từ khóa phải có từ 1 đến 255 ký tự, chỉ gửi một lần.',
      });
    } else {
      q = req.query.q.trim();
    }
  }

  if (req.query.active !== undefined) {
    if (req.query.active !== 'true' && req.query.active !== 'false') {
      details.push({
        field: 'active',
        message: 'Chỉ chấp nhận true hoặc false, chỉ gửi một lần.',
      });
    } else {
      active = req.query.active === 'true';
    }
  }

  const offset = (page - 1) * pageSize;

  if (
    page !== undefined &&
    pageSize !== undefined &&
    !Number.isSafeInteger(offset)
  ) {
    details.push({
      field: 'page',
      message: 'Giá trị phân trang vượt giới hạn xử lý.',
    });
  }

  if (!finishValidation(details, next)) {
    return;
  }

  req.validatedQuery = {
    page,
    pageSize,
    offset,
    q,
    categoryId,
    active,
  };

  return next();
}