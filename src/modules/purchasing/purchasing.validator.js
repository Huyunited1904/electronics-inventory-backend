import { AppError } from '../../utils/app-error.js';

function fail(next, details) {
  return next(
    new AppError(
      400,
      'VALIDATION_ERROR',
      'Dữ liệu đầu vào không hợp lệ.',
      details,
    ),
  );
}

function validId(value) {
  return Number.isInteger(value) &&
    value >= 1 &&
    value <= 2147483647;
}

function checkQuery(req, details) {
  for (const field of Object.keys(req.query)) {
    details.push({
      field,
      message: 'API này không hỗ trợ query parameter.',
    });
  }
}

function checkBody(body, allowedFields, details) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    details.push({
      field: 'body',
      message: 'Body phải là một đối tượng JSON.',
    });

    return false;
  }

  for (const field of Object.keys(body)) {
    if (!allowedFields.includes(field)) {
      details.push({
        field,
        message: 'Trường không được hỗ trợ.',
      });
    }
  }

  return true;
}

export function validateReceiptId(req, res, next) {
  const details = [];
  const raw = req.params.id;
  const id = Number(raw);

  if (!/^[0-9]+$/.test(raw) || !validId(id)) {
    details.push({
      field: 'id',
      message: 'ID phiếu phải là số nguyên từ 1 đến 2147483647.',
    });
  }

  checkQuery(req, details);

  if (details.length > 0) {
    return fail(next, details);
  }

  req.validatedParams = { id };
  return next();
}

export function validateCreateReceipt(req, res, next) {
  const details = [];
  checkQuery(req, details);

  if (!checkBody(req.body, ['supplierId'], details)) {
    return fail(next, details);
  }

  if (!validId(req.body.supplierId)) {
    details.push({
      field: 'supplierId',
      message: 'ID nhà cung cấp phải là số nguyên dương hợp lệ.',
    });
  }

  if (details.length > 0) {
    return fail(next, details);
  }

  req.validatedBody = { supplierId: req.body.supplierId };
  return next();
}

export function validateAddReceiptItem(req, res, next) {
  const details = [];

  if (
    !checkBody(
      req.body,
      ['productId', 'quantity', 'unitCost'],
      details,
    )
  ) {
    return fail(next, details);
  }

  if (!validId(req.body.productId)) {
    details.push({
      field: 'productId',
      message: 'ID sản phẩm phải là số nguyên dương hợp lệ.',
    });
  }

  if (!validId(req.body.quantity)) {
    details.push({
      field: 'quantity',
      message: 'Số lượng phải là số nguyên từ 1 đến 2147483647.',
    });
  }

  const priceValid =
    typeof req.body.unitCost === 'string' &&
    /^[0-9]{1,13}(\.[0-9]{1,2})?$/.test(req.body.unitCost);

  let unitCost;

  if (!priceValid) {
    details.push({
      field: 'unitCost',
      message: 'Giá nhập phải là chuỗi thập phân không âm, tối đa 2 số lẻ.',
    });
  } else {
    const [integer, fraction = ''] = req.body.unitCost.split('.');
    const normalizedInteger = integer.replace(/^0+(?=\d)/, '');

    unitCost = `${normalizedInteger}.${fraction.padEnd(2, '0')}`;
  }

  if (details.length > 0) {
    return fail(next, details);
  }

  req.validatedBody = {
    productId: req.body.productId,
    quantity: req.body.quantity,
    unitCost,
  };

  return next();
}

// Endpoint confirm không nhận body, kể cả {}.
export function rejectRequestBody(req, res, next) {
  let receivedBytes = 0;

  req.on('data', (chunk) => {
    receivedBytes += chunk.length;
  });

  req.on('end', () => {
    if (receivedBytes > 0) {
      return fail(next, [
        {
          field: 'body',
          message: 'API này không nhận request body.',
        },
      ]);
    }

    return next();
  });

  req.on('error', next);
}