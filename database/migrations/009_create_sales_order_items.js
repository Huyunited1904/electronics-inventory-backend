export async function up(knex) {
  await knex.raw(`
    CREATE TABLE sales_order_items (
      id INT NOT NULL AUTO_INCREMENT,
      order_id INT NOT NULL,
      product_id INT NOT NULL,
      quantity INT NOT NULL,
      unit_price DECIMAL(15, 2) NOT NULL,

      PRIMARY KEY (id),

      CONSTRAINT uq_sales_order_items_product
        UNIQUE (order_id, product_id),

      CONSTRAINT fk_sales_order_items_order
        FOREIGN KEY (order_id)
        REFERENCES sales_orders(id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,

      CONSTRAINT fk_sales_order_items_product
        FOREIGN KEY (product_id)
        REFERENCES products(id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,

      CONSTRAINT chk_sales_order_items_quantity
        CHECK (quantity > 0),

      CONSTRAINT chk_sales_order_items_unit_price
        CHECK (unit_price >= 0)
    )
    ENGINE = InnoDB
    DEFAULT CHARACTER SET = utf8mb4
    COLLATE = utf8mb4_0900_as_ci
  `);
}

export async function down(knex) {
  await knex.schema.dropTable('sales_order_items');
}