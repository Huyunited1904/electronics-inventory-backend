const secret = process.env.JWT_SECRET;

if (!secret || !/^[0-9a-f]{64}$/i.test(secret)) {
  throw new Error(
    'JWT_SECRET phải là chuỗi hex ngẫu nhiên dài 64 ký tự.',
  );
}

export const jwtConfig = {
  secret,
  algorithm: 'HS256',
  expiresIn: 3600,
};