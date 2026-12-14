export async function up(knex) {
  await knex.raw(`
    CREATE TABLE users (
      id INT NOT NULL AUTO_INCREMENT,
      full_name VARCHAR(100) NOT NULL,
      email VARCHAR(255) NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      role ENUM('ADMIN', 'STAFF') NOT NULL DEFAULT 'STAFF',
      active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at DATETIME NOT NULL,
      updated_at DATETIME NOT NULL,

      PRIMARY KEY (id),
      CONSTRAINT uq_users_email UNIQUE (email),
      CONSTRAINT chk_users_active CHECK (active IN (0, 1))
    )
    ENGINE = InnoDB
    DEFAULT CHARACTER SET = utf8mb4
    COLLATE = utf8mb4_bin
  `);
}

export async function down(knex) {
  await knex.schema.dropTable('users');
}