import { AppError } from '../../utils/app-error.js';

export function validateLogin(req, res, next) {
  const body = req.body;

  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return next(
      new AppError(
        400,
        'VALIDATION_ERROR',
        'Body phải là một đối tượng JSON.',
      ),
    );
  }

  const details = [];
  const allowedFields = ['email', 'password'];

  for (const field of Object.keys(body)) {
    if (!allowedFields.includes(field)) {
      details.push({
        field,
        message: 'Trường không được hỗ trợ.',
      });
    }
  }

  const email =
    typeof body.email === 'string'
      ? body.email.trim().toLowerCase()
      : '';

  if (
    !email ||
    [...email].length > 255 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    details.push({
      field: 'email',
      message: 'Email không hợp lệ.',
    });
  }

  if (typeof body.password !== 'string' || body.password.length === 0) {
    details.push({
      field: 'password',
      message: 'Mật khẩu phải là chuỗi không rỗng.',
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

  req.validatedBody = {
    email,
    password: body.password,
  };

  return next();
}