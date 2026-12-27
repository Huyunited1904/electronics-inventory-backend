import { AppError } from '../../utils/app-error.js';

function reject(next, details) {
  return next(
    new AppError(
      400,
      'VALIDATION_ERROR',
      'Dữ liệu đầu vào không hợp lệ.',
      details,
    ),
  );
}

export function validateCreateSupplier(req, res, next) {
  const body = req.body;

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return reject(next, [
      { field: 'body', message: 'Body phải là một đối tượng JSON.' },
    ]);
  }

  const details = [];
  const allowed = ['name', 'phone', 'email', 'address'];

  for (const field of Object.keys(body)) {
    if (!allowed.includes(field)) {
      details.push({ field, message: 'Trường không được hỗ trợ.' });
    }
  }

  for (const field of Object.keys(req.query)) {
    details.push({ field, message: 'Không hỗ trợ query parameter.' });
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';

  if (!name || [...name].length > 255) {
    details.push({
      field: 'name',
      message: 'Tên phải có từ 1 đến 255 ký tự.',
    });
  }

  function optionalText(field, max) {
    const value = body[field];

    if (value === undefined || value === null) {
      return null;
    }

    if (typeof value !== 'string') {
      details.push({ field, message: 'Phải là chuỗi hoặc null.' });
      return null;
    }

    const text = value.trim();

    if ([...text].length > max) {
      details.push({ field, message: `Tối đa ${max} ký tự.` });
    }

    return text || null;
  }

  const phone = optionalText('phone', 20);
  const email = optionalText('email', 255);
  const address = optionalText('address', 500);

  if (
    phone !== null &&
    (!/^\+?[0-9 ()-]+$/.test(phone) || !/[0-9]/.test(phone))
  ) {
    details.push({
      field: 'phone',
      message: 'Số điện thoại không đúng định dạng.',
    });
  }

  if (email !== null && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    details.push({
      field: 'email',
      message: 'Email không đúng định dạng.',
    });
  }

  if (details.length > 0) {
    return reject(next, details);
  }

  req.validatedBody = { name, phone, email, address };
  return next();
}

function readInteger(raw, field, max, details) {
  const value = Number(raw);

  if (
    typeof raw !== 'string' ||
    !/^[0-9]+$/.test(raw) ||
    !Number.isSafeInteger(value) ||
    value < 1 ||
    value > max
  ) {
    details.push({
      field,
      message: `Phải là số nguyên từ 1 đến ${max}, chỉ gửi một lần.`,
    });

    return undefined;
  }

  return value;
}

export function validateSupplierId(req, res, next) {
  const details = [];
  const id = readInteger(req.params.id, 'id', 2147483647, details);

  for (const field of Object.keys(req.query)) {
    details.push({ field, message: 'Không hỗ trợ query parameter.' });
  }

  if (details.length > 0) {
    return reject(next, details);
  }

  req.validatedParams = { id };
  return next();
}

export function validateListSuppliers(req, res, next) {
  const details = [];
  const allowed = ['page', 'pageSize', 'q'];

  for (const field of Object.keys(req.query)) {
    if (!allowed.includes(field)) {
      details.push({ field, message: 'Query không được hỗ trợ.' });
    }
  }

  const page = req.query.page === undefined
    ? 1
    : readInteger(req.query.page, 'page', 2147483647, details);

  const pageSize = req.query.pageSize === undefined
    ? 20
    : readInteger(req.query.pageSize, 'pageSize', 100, details);

  let q;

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

  if (details.length > 0) {
    return reject(next, details);
  }

  req.validatedQuery = {
    page,
    pageSize,
    offset: (page - 1) * pageSize,
    q,
  };

  return next();
}