export async function up(knex) {
  await knex.raw(`
    CREATE TABLE categories (
      id INT NOT NULL AUTO_INCREMENT,
      name VARCHAR(100) NOT NULL,

      PRIMARY KEY (id),
      CONSTRAINT uq_categories_name UNIQUE (name)
    )
    ENGINE = InnoDB
    DEFAULT CHARACTER SET = utf8mb4
    COLLATE = utf8mb4_0900_as_ci
  `);
}

export async function down(knex) {
  await knex.schema.dropTable('categories');
}