import { AppError } from '../../utils/app-error.js';

const MAX_INT = 2147483647;

function validationError(message) {
  return new AppError(
    400,
    'VALIDATION_ERROR',
    message,
  );
}

function rejectQuery(req) {
  if (Object.keys(req.query).length > 0) {
    throw validationError('API này không hỗ trợ query parameters.');
  }
}

function isPositiveInteger(value) {
  return Number.isInteger(value)
    && value >= 1
    && value <= MAX_INT;
}

export function validateSalesOrderId(req, res, next) {
  try {
    rejectQuery(req);

    const rawId = req.params.id;

    if (
      typeof rawId !== 'string'
      || !/^[1-9]\d*$/.test(rawId)
      || !isPositiveInteger(Number(rawId))
    ) {
      throw validationError('ID đơn bán không hợp lệ.');
    }

    next();
  } catch (error) {
    next(error);
  }
}

export function validateAddSalesOrderItem(req, res, next) {
  try {
    rejectQuery(req);

    const body = req.body;

    if (
      body === null
      || typeof body !== 'object'
      || Array.isArray(body)
    ) {
      throw validationError('Body phải là một JSON object.');
    }

    const allowedFields = new Set([
      'productId',
      'quantity',
    ]);

    const unknownFields = Object.keys(body).filter(
      (field) => !allowedFields.has(field),
    );

    if (unknownFields.length > 0) {
      throw validationError(
        'Body chỉ được chứa productId và quantity.',
      );
    }

    if (!isPositiveInteger(body.productId)) {
      throw validationError(
        `productId phải là số nguyên từ 1 đến ${MAX_INT}.`,
      );
    }

    if (!isPositiveInteger(body.quantity)) {
      throw validationError(
        `quantity phải là số nguyên từ 1 đến ${MAX_INT}.`,
      );
    }

    req.validatedBody = {
      productId: body.productId,
      quantity: body.quantity,
    };

    next();
  } catch (error) {
    next(error);
  }
}

// Dùng sau express.raw() ở các route không cho gửi body.
export function validateEmptySalesOrderBody(req, res, next) {
  try {
    rejectQuery(req);

    if (
      req.body !== undefined
      && (!Buffer.isBuffer(req.body) || req.body.length > 0)
    ) {
      throw validationError('API này không nhận request body.');
    }

    next();
  } catch (error) {
    next(error);
  }
}