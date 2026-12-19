import argon2 from 'argon2';
import jwt from 'jsonwebtoken';

import { jwtConfig } from '../../config/jwt.js';
import { AppError } from '../../utils/app-error.js';
import { findUserByEmail } from '../users/users.repository.js';

export async function login({ email, password }) {
  const user = await findUserByEmail(email);

  if (!user) {
    throw invalidCredentials();
  }

  const passwordMatches = await argon2.verify(
    user.password_hash,
    password,
  );

  if (!passwordMatches) {
    throw invalidCredentials();
  }

  if (!user.active) {
    throw new AppError(
      403,
      'ACCOUNT_DISABLED',
      'Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.',
    );
  }

  const accessToken = jwt.sign({}, jwtConfig.secret, {
    algorithm: jwtConfig.algorithm,
    subject: String(user.id),
    expiresIn: jwtConfig.expiresIn,
  });

  return {
    accessToken,
    tokenType: 'Bearer',
    expiresIn: jwtConfig.expiresIn,
    user: {
      id: user.id,
      fullName: user.full_name,
      email: user.email,
      role: user.role,
    },
  };
}

function invalidCredentials() {
  return new AppError(
    401,
    'INVALID_CREDENTIALS',
    'Email hoặc mật khẩu không chính xác.',
  );
}