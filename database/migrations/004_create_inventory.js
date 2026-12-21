export async function up(knex) {
  await knex.raw(`
    CREATE TABLE inventory (
      product_id INT NOT NULL,
      quantity INT NOT NULL DEFAULT 0,
      updated_at DATETIME NOT NULL,

      PRIMARY KEY (product_id),
      CONSTRAINT chk_inventory_quantity CHECK (quantity >= 0),

      CONSTRAINT fk_inventory_product
        FOREIGN KEY (product_id)
        REFERENCES products(id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT
    )
    ENGINE = InnoDB
    DEFAULT CHARACTER SET = utf8mb4
    COLLATE = utf8mb4_0900_as_ci
  `);
}

export async function down(knex) {
  await knex.schema.dropTable('inventory');
}