import { dbConfig } from './src/config/env.js';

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