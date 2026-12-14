import argon2 from 'argon2';
import pool from '../src/config/db.js';

async function seedAdmin() {
  const fullName = process.env.ADMIN_FULL_NAME?.trim();
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!fullName || [...fullName].length > 100) {
    throw new Error('ADMIN_FULL_NAME phải có từ 1 đến 100 ký tự.');
  }

  if (
    !email ||
    email.length > 255 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    throw new Error('ADMIN_EMAIL không hợp lệ.');
  }

  if (
    typeof password !== 'string' ||
    [...password].length < 15 ||
    [...password].length > 64
  ) {
    throw new Error('ADMIN_PASSWORD phải có từ 15 đến 64 ký tự.');
  }

  const [users] = await pool.execute(
    'SELECT id, role, active FROM users WHERE email = ? LIMIT 1',
    [email],
  );

  if (users.length > 0) {
    const user = users[0];

    if (user.role !== 'ADMIN' || !user.active) {
      throw new Error(
        'Email đã thuộc tài khoản không phải ADMIN đang hoạt động. Seed không thay đổi tài khoản này.',
      );
    }

    console.log('ADMIN đã tồn tại. Không thay đổi tài khoản hoặc mật khẩu.');
    return;
  }

  const passwordHash = await argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });

  await pool.execute(
    `INSERT INTO users
      (full_name, email, password_hash, role, active, created_at, updated_at)
     VALUES (?, ?, ?, 'ADMIN', TRUE, UTC_TIMESTAMP(), UTC_TIMESTAMP())`,
    [fullName, email, passwordHash],
  );

  console.log('Tạo tài khoản ADMIN thành công.');
}

try {
  await seedAdmin();
} catch (error) {
  if (error.code === 'ER_DUP_ENTRY') {
    console.error(
      'Không tạo ADMIN: email đã tồn tại, có thể do một tiến trình seed khác vừa tạo.',
    );
  } else {
    console.error('Seed ADMIN thất bại:', error.message);
  }

  process.exitCode = 1;
} finally {
  await pool.end();
}