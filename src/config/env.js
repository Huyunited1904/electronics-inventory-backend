function readPort(name, defaultValue) {
  const rawValue = process.env[name] ?? String(defaultValue);

  if (!/^\d+$/.test(rawValue)) {
    throw new Error(`${name} phải là số nguyên từ 1 đến 65535.`);
  }

  const value = Number(rawValue);

  if (!Number.isInteger(value) || value < 1 || value > 65535) {
    throw new Error(`${name} phải là số nguyên từ 1 đến 65535.`);
  }

  return value;
}

function readRequired(name) {
  const value = process.env[name];

  if (value === undefined || value.trim() === '') {
    throw new Error(`Thiếu cấu hình ${name}.`);
  }

  return value;
}

const port = readPort('PORT', 3000);

const dbConfig = {
  host: readRequired('DB_HOST'),
  port: readPort('DB_PORT', 3306),
  user: readRequired('DB_USER'),
  password: readRequired('DB_PASSWORD'),
  database: readRequired('DB_NAME'),
};


export { port, dbConfig };