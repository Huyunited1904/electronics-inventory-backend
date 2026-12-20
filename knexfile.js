import { dbConfig } from './src/config/env.js';
if (
  process.env.NODE_ENV === 'test' &&
  dbConfig.database !== 'electronics_inventory_test'
) {
  throw new Error('Migration test phải dùng electronics_inventory_test.');
}
export default {
  client: 'mysql2',

  connection: {
    ...dbConfig,
    timezone: 'Z',
    allowPublicKeyRetrieval:
      dbConfig.host === '127.0.0.1' ||
      dbConfig.host === 'localhost',
  },

  pool: {
    min: 0,
    max: 2,
  },

  migrations: {
    directory: './database/migrations',
    loadExtensions: ['.js'],
    tableName: 'knex_migrations',
    disableTransactions: true,
  },
};