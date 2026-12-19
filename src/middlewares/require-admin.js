import { AppError } from '../utils/app-error.js';

export function requireAdmin(req, res, next) {
  if (!req.user) {
    res.set('WWW-Authenticate', 'Bearer');

    return next(
      new AppError(
        401,
        'AUTH_REQUIRED',
        'Vui lòng đăng nhập để tiếp tục.',
      ),
    );
  }

  if (req.user.role !== 'ADMIN') {
    return next(
      new AppError(
        403,
        'FORBIDDEN',
        'Bạn không có quyền thực hiện thao tác này.',
      ),
    );
  }

  return next();
}