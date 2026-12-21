export async function up(knex) {
  await knex.raw(`
    CREATE TABLE stock_receipts (
      id INT NOT NULL AUTO_INCREMENT,
      supplier_id INT NOT NULL,
      created_by INT NOT NULL,
      status ENUM('DRAFT', 'CONFIRMED', 'CANCELLED')
        NOT NULL DEFAULT 'DRAFT',
      created_at DATETIME NOT NULL,
      confirmed_by INT NULL,
      confirmed_at DATETIME NULL,

      PRIMARY KEY (id),

      CONSTRAINT fk_stock_receipts_supplier
        FOREIGN KEY (supplier_id)
        REFERENCES suppliers(id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,

      CONSTRAINT fk_stock_receipts_created_by
        FOREIGN KEY (created_by)
        REFERENCES users(id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,

      CONSTRAINT fk_stock_receipts_confirmed_by
        FOREIGN KEY (confirmed_by)
        REFERENCES users(id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,

      CONSTRAINT chk_stock_receipts_confirmation CHECK (
        (
          status = 'CONFIRMED'
          AND confirmed_by IS NOT NULL
          AND confirmed_at IS NOT NULL
        )
        OR
        (
          status IN ('DRAFT', 'CANCELLED')
          AND confirmed_by IS NULL
          AND confirmed_at IS NULL
        )
      )
    )
    ENGINE = InnoDB
    DEFAULT CHARACTER SET = utf8mb4
    COLLATE = utf8mb4_0900_as_ci
  `);
}

export async function down(knex) {
  await knex.schema.dropTable('stock_receipts');
}