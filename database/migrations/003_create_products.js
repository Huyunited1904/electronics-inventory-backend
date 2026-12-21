export async function up(knex) {
  await knex.raw(`
    CREATE TABLE products (
      id INT NOT NULL AUTO_INCREMENT,
      sku VARCHAR(50) NOT NULL,
      name VARCHAR(255) NOT NULL,
      category_id INT NOT NULL,
      sale_price DECIMAL(15,2) NOT NULL,
      active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at DATETIME NOT NULL,
      updated_at DATETIME NOT NULL,

      PRIMARY KEY (id),
      CONSTRAINT uq_products_sku UNIQUE (sku),
      CONSTRAINT chk_products_sale_price CHECK (sale_price >= 0),
      CONSTRAINT chk_products_active CHECK (active IN (0, 1)),

      INDEX idx_products_category_id (category_id),

      CONSTRAINT fk_products_category
        FOREIGN KEY (category_id)
        REFERENCES categories(id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT
    )
    ENGINE = InnoDB
    DEFAULT CHARACTER SET = utf8mb4
    COLLATE = utf8mb4_0900_as_ci
  `);
}

export async function down(knex) {
  await knex.schema.dropTable('products');
}