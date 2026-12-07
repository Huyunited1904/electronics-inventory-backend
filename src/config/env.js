const rawPort = process.env.PORT ?? '3000';

if (!/^\d+$/.test(rawPort)) {
  throw new Error('PORT phải là số nguyên từ 1 đến 65535.');
}

const port = Number(rawPort);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT phải là số nguyên từ 1 đến 65535.');
}

export { port };