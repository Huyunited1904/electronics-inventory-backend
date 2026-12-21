export async function up(knex) {
  await knex.raw(`
    CREATE TABLE stock_receipt_items (
      id INT NOT NULL AUTO_INCREMENT,
      receipt_id INT NOT NULL,
      product_id INT NOT NULL,
      quantity INT NOT NULL,
      unit_cost DECIMAL(15,2) NOT NULL,

      PRIMARY KEY (id),

      CONSTRAINT uq_stock_receipt_items_product
        UNIQUE (receipt_id, product_id),

      CONSTRAINT chk_stock_receipt_items_quantity
        CHECK (quantity > 0),

      CONSTRAINT chk_stock_receipt_items_unit_cost
        CHECK (unit_cost >= 0),

      CONSTRAINT fk_stock_receipt_items_receipt
        FOREIGN KEY (receipt_id)
        REFERENCES stock_receipts(id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,

      CONSTRAINT fk_stock_receipt_items_product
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
  await knex.schema.dropTable('stock_receipt_items');
}