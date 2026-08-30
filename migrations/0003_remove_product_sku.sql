PRAGMA foreign_keys = OFF;

CREATE TABLE products_without_sku (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  description TEXT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  updated_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  archived_at TEXT,
  CHECK (
    (is_active = 1 AND archived_at IS NULL)
    OR (is_active = 0 AND archived_at IS NOT NULL)
  )
);

INSERT INTO products_without_sku (
  id, name, category_id, description, is_active,
  created_by, updated_by, created_at, updated_at, archived_at
)
SELECT
  id, name, category_id, description, is_active,
  created_by, updated_by, created_at, updated_at, archived_at
FROM products;

DROP TRIGGER inventory_transactions_validate_before_insert;
DROP TABLE products;
ALTER TABLE products_without_sku RENAME TO products;

CREATE INDEX idx_products_name_active
  ON products (name, is_active);

CREATE TRIGGER products_create_balance
AFTER INSERT ON products
BEGIN
  INSERT INTO inventory_balances (product_id)
  VALUES (NEW.id);
END;

CREATE TRIGGER inventory_transactions_validate_before_insert
BEFORE INSERT ON inventory_transactions
BEGIN
  SELECT RAISE(ABORT, 'Inventory balance row is missing')
  WHERE NOT EXISTS (
    SELECT 1
    FROM inventory_balances
    WHERE product_id = NEW.product_id
  );

  SELECT RAISE(ABORT, 'Inventory balance projection is inconsistent')
  WHERE (
    SELECT quantity_on_hand
    FROM inventory_balances
    WHERE product_id = NEW.product_id
  ) != COALESCE(
    (
      SELECT SUM(quantity_delta)
      FROM inventory_transactions
      WHERE product_id = NEW.product_id
    ),
    0
  );

  SELECT RAISE(ABORT, 'Inventory quantity cannot become negative')
  WHERE (
    SELECT quantity_on_hand
    FROM inventory_balances
    WHERE product_id = NEW.product_id
  ) + NEW.quantity_delta < 0;

  SELECT RAISE(ABORT, 'Correction record is missing')
  WHERE NEW.entry_kind = 'CORRECTION_COMPENSATION'
    AND NOT EXISTS (
      SELECT 1
      FROM inventory_corrections
      WHERE id = NEW.correction_id
    );

  SELECT RAISE(ABORT, 'Correction compensation does not match correction')
  WHERE NEW.entry_kind = 'CORRECTION_COMPENSATION'
    AND (
      NEW.product_id != (
        SELECT original_product.id
        FROM inventory_corrections AS correction
        JOIN inventory_transactions AS original_transaction
          ON original_transaction.id = correction.original_transaction_id
        JOIN products AS original_product
          ON original_product.id = original_transaction.product_id
        WHERE correction.id = NEW.correction_id
      )
      OR NEW.quantity_delta != (
        SELECT new_quantity_delta - old_quantity_delta
        FROM inventory_corrections
        WHERE id = NEW.correction_id
      )
    );
END;

PRAGMA foreign_keys = ON;
