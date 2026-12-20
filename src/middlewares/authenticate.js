import jwt from 'jsonwebtoken';

import { jwtConfig } from '../config/jwt.js';
import { AppError } from '../utils/app-error.js';
import { findUserById } from '../modules/users/users.repository.js';

export async function authenticate(req, res, next) {
  const authorization = req.get('Authorization');

  if (!authorization) {
    res.set('WWW-Authenticate', 'Bearer');

    return next(
      new AppError(
        401,
        'AUTH_REQUIRED',
        'Vui lòng đăng nhập để tiếp tục.',
      ),
    );
  }

  const match = /^Bearer\s+(\S+)$/i.exec(authorization);

  if (!match) {
    return rejectToken(res, next);
  }

  let payload;

  try {
    payload = jwt.verify(match[1], jwtConfig.secret, {
      algorithms: [jwtConfig.algorithm],
    });
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      res.set('WWW-Authenticate', 'Bearer');

      return next(
        new AppError(
          401,
          'TOKEN_EXPIRED',
          'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
        ),
      );
    }

    return rejectToken(res, next);
  }

  const now = Math.floor(Date.now() / 1000);

  if (
    typeof payload !== 'object' ||
    payload === null ||
    typeof payload.sub !== 'string' ||
    !/^[1-9]\d*$/.test(payload.sub) ||
    !Number.isSafeInteger(Number(payload.sub)) ||
    !Number.isInteger(payload.iat) ||
    !Number.isInteger(payload.exp) ||
    payload.iat > now ||
    payload.exp <= payload.iat ||
    payload.exp - payload.iat !== jwtConfig.expiresIn
  ) {
    return rejectToken(res, next);
  }

  try {
    const user = await findUserById(payload.sub);

    if (!user) {
      return rejectToken(res, next);
    }

    if (!user.active) {
      return next(
        new AppError(
          403,
          'ACCOUNT_DISABLED',
          'Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.',
        ),
      );
    }

    req.user = {
      id: user.id,
      fullName: user.full_name,
      email: user.email,
      role: user.role,
    };

    return next();
  } catch (error) {
    return next(error);
  }
}

function rejectToken(res, next) {
  res.set('WWW-Authenticate', 'Bearer');

  return next(
    new AppError(
      401,
      'INVALID_TOKEN',
      'Thông tin xác thực không hợp lệ.',
    ),
  );
}