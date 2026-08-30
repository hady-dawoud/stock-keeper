PRAGMA foreign_keys = OFF;

DROP TRIGGER IF EXISTS products_create_balance;
DROP TRIGGER IF EXISTS inventory_transactions_validate_before_insert;
DROP TRIGGER IF EXISTS inventory_transactions_update_balance;
DROP TRIGGER IF EXISTS inventory_transactions_immutable_update;
DROP TRIGGER IF EXISTS inventory_transactions_immutable_delete;
DROP TRIGGER IF EXISTS inventory_corrections_complete_compensation_link;
DROP TRIGGER IF EXISTS inventory_corrections_immutable_update;
DROP TRIGGER IF EXISTS inventory_corrections_immutable_delete;

CREATE TABLE inventory_balances_new (
  product_id TEXT PRIMARY KEY REFERENCES products(id) ON DELETE RESTRICT,
  quantity_in_stock INTEGER NOT NULL DEFAULT 0 CHECK (quantity_in_stock >= 0),
  quantity_in_market INTEGER NOT NULL DEFAULT 0 CHECK (quantity_in_market >= 0),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO inventory_balances_new (
  product_id, quantity_in_stock, quantity_in_market, updated_at
)
SELECT product_id, quantity_on_hand, 0, updated_at
FROM inventory_balances;

DROP TABLE inventory_balances;
ALTER TABLE inventory_balances_new RENAME TO inventory_balances;

CREATE TABLE inventory_transactions_new (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  transaction_type TEXT NOT NULL CHECK (
    transaction_type IN ('IN_STOCK', 'IN_MARKET', 'SOLD', 'RETURNED', 'LOST', 'EXPIRED', 'ADJUSTMENT')
  ),
  location TEXT NOT NULL CHECK (location IN ('WAREHOUSE', 'MARKET')),
  quantity_abs INTEGER NOT NULL CHECK (quantity_abs > 0),
  quantity_delta INTEGER NOT NULL CHECK (quantity_delta != 0),
  occurred_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  note TEXT,
  entry_kind TEXT NOT NULL DEFAULT 'ORIGINAL' CHECK (
    entry_kind IN ('ORIGINAL', 'CORRECTION_COMPENSATION')
  ),
  correction_id TEXT REFERENCES inventory_corrections(id) ON DELETE RESTRICT,
  idempotency_key TEXT NOT NULL UNIQUE,
  expires_at TEXT,
  CHECK (quantity_abs = abs(quantity_delta)),
  CHECK (
    expires_at IS NULL
    OR expires_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
  ),
  CHECK (
    (transaction_type = 'IN_STOCK' AND location = 'WAREHOUSE' AND quantity_delta > 0)
    OR (transaction_type = 'IN_MARKET' AND location = 'MARKET' AND quantity_delta > 0)
    OR (transaction_type = 'SOLD' AND location = 'MARKET' AND quantity_delta < 0)
    OR (transaction_type = 'RETURNED' AND location = 'MARKET' AND quantity_delta > 0)
    OR (transaction_type IN ('LOST', 'EXPIRED') AND quantity_delta < 0)
    OR (transaction_type = 'ADJUSTMENT')
  ),
  CHECK (
    (entry_kind = 'ORIGINAL' AND correction_id IS NULL)
    OR (entry_kind = 'CORRECTION_COMPENSATION' AND correction_id IS NOT NULL)
  )
);

INSERT INTO inventory_transactions_new (
  id, product_id, transaction_type, location, quantity_abs, quantity_delta,
  occurred_at, created_at, created_by, note, entry_kind, correction_id,
  idempotency_key, expires_at
)
SELECT
  id,
  product_id,
  CASE transaction_type
    WHEN 'ADD' THEN 'IN_STOCK'
    WHEN 'SOLD' THEN 'ADJUSTMENT'
    WHEN 'RETURNED' THEN 'ADJUSTMENT'
    ELSE transaction_type
  END,
  'WAREHOUSE',
  quantity_abs,
  quantity_delta,
  occurred_at,
  created_at,
  created_by,
  note,
  entry_kind,
  correction_id,
  idempotency_key,
  NULL
FROM inventory_transactions;

DROP TABLE inventory_transactions;
ALTER TABLE inventory_transactions_new RENAME TO inventory_transactions;

CREATE INDEX idx_transactions_product_occurred
  ON inventory_transactions (product_id, occurred_at, created_at);

CREATE INDEX idx_transactions_type_occurred
  ON inventory_transactions (transaction_type, occurred_at, created_at);

CREATE INDEX idx_transactions_creator_occurred
  ON inventory_transactions (created_by, occurred_at, created_at);

DROP TRIGGER IF EXISTS products_create_balance;
DROP TRIGGER IF EXISTS inventory_transactions_validate_before_insert;
DROP TRIGGER IF EXISTS inventory_transactions_update_balance;
DROP TRIGGER IF EXISTS inventory_transactions_immutable_update;
DROP TRIGGER IF EXISTS inventory_transactions_immutable_delete;

CREATE TRIGGER products_create_balance
AFTER INSERT ON products
BEGIN
  INSERT INTO inventory_balances (product_id, quantity_in_stock, quantity_in_market)
  VALUES (NEW.id, 0, 0);
END;

CREATE TRIGGER inventory_transactions_validate_before_insert
BEFORE INSERT ON inventory_transactions
BEGIN
  SELECT CASE
    WHEN NOT EXISTS (
      SELECT 1
      FROM inventory_balances
      WHERE product_id = NEW.product_id
    ) THEN RAISE(ABORT, 'Inventory balance row is missing')
  END;

  SELECT CASE
    WHEN (
      SELECT quantity_in_stock
      FROM inventory_balances
      WHERE product_id = NEW.product_id
    ) != COALESCE(
      (
        SELECT SUM(
          CASE
            WHEN transaction_type = 'IN_MARKET' THEN -quantity_abs
            WHEN location = 'WAREHOUSE' THEN quantity_delta
            ELSE 0
          END
        )
        FROM inventory_transactions
        WHERE product_id = NEW.product_id
      ),
      0
    ) THEN RAISE(ABORT, 'Inventory balance projection is inconsistent')
  END;

  SELECT CASE
    WHEN (
      SELECT quantity_in_market
      FROM inventory_balances
      WHERE product_id = NEW.product_id
    ) != COALESCE(
      (
        SELECT SUM(
          CASE
            WHEN location = 'MARKET' THEN quantity_delta
            ELSE 0
          END
        )
        FROM inventory_transactions
        WHERE product_id = NEW.product_id
      ),
      0
    ) THEN RAISE(ABORT, 'Inventory balance projection is inconsistent')
  END;

  SELECT CASE
    WHEN (
      SELECT quantity_in_stock
      FROM inventory_balances
      WHERE product_id = NEW.product_id
    ) + CASE
      WHEN NEW.transaction_type = 'IN_MARKET' THEN -NEW.quantity_abs
      WHEN NEW.location = 'WAREHOUSE' THEN NEW.quantity_delta
      ELSE 0
    END < 0
    THEN RAISE(ABORT, 'Inventory quantity cannot become negative')
  END;

  SELECT CASE
    WHEN (
      SELECT quantity_in_market
      FROM inventory_balances
      WHERE product_id = NEW.product_id
    ) + CASE
      WHEN NEW.location = 'MARKET' THEN NEW.quantity_delta
      ELSE 0
    END < 0
    THEN RAISE(ABORT, 'Inventory quantity cannot become negative')
  END;

  SELECT CASE
    WHEN NEW.entry_kind = 'CORRECTION_COMPENSATION'
      AND NOT EXISTS (
        SELECT 1
        FROM inventory_corrections
        WHERE id = NEW.correction_id
      ) THEN RAISE(ABORT, 'Correction record is missing')
  END;

  SELECT CASE
    WHEN NEW.entry_kind = 'CORRECTION_COMPENSATION'
      AND (
        NEW.product_id != (
          SELECT original_transaction.product_id
          FROM inventory_corrections AS correction
          JOIN inventory_transactions AS original_transaction
            ON original_transaction.id = correction.original_transaction_id
          WHERE correction.id = NEW.correction_id
        )
        OR NOT (
          (
            NEW.quantity_delta = (
              SELECT new_quantity_delta - old_quantity_delta
              FROM inventory_corrections
              WHERE id = NEW.correction_id
            )
            AND NEW.location = (
              SELECT original_transaction.location
              FROM inventory_corrections AS correction
              JOIN inventory_transactions AS original_transaction
                ON original_transaction.id = correction.original_transaction_id
              WHERE correction.id = NEW.correction_id
            )
          )
          OR (
            (
              SELECT original_transaction.transaction_type
              FROM inventory_corrections AS correction
              JOIN inventory_transactions AS original_transaction
                ON original_transaction.id = correction.original_transaction_id
              WHERE correction.id = NEW.correction_id
            ) = 'IN_MARKET'
            AND NEW.transaction_type = 'ADJUSTMENT'
            AND NEW.location = 'WAREHOUSE'
            AND NEW.quantity_delta = (
              SELECT old_quantity_delta - new_quantity_delta
              FROM inventory_corrections
              WHERE id = NEW.correction_id
            )
          )
        )
      ) THEN RAISE(ABORT, 'Correction compensation does not match correction')
  END;
END;

CREATE TRIGGER inventory_transactions_update_balance
AFTER INSERT ON inventory_transactions
BEGIN
  UPDATE inventory_balances
  SET quantity_in_stock = quantity_in_stock + CASE
        WHEN NEW.transaction_type = 'IN_MARKET' THEN -NEW.quantity_abs
        WHEN NEW.location = 'WAREHOUSE' THEN NEW.quantity_delta
        ELSE 0
      END,
      quantity_in_market = quantity_in_market + CASE
        WHEN NEW.location = 'MARKET' THEN NEW.quantity_delta
        ELSE 0
      END,
      updated_at = CURRENT_TIMESTAMP
  WHERE product_id = NEW.product_id;

  SELECT CASE
    WHEN changes() != 1 THEN RAISE(ABORT, 'Inventory balance update failed')
  END;
END;

CREATE TRIGGER inventory_transactions_immutable_update
BEFORE UPDATE ON inventory_transactions
BEGIN
  SELECT RAISE(ABORT, 'Inventory transactions are immutable');
END;

CREATE TRIGGER inventory_transactions_immutable_delete
BEFORE DELETE ON inventory_transactions
BEGIN
  SELECT RAISE(ABORT, 'Inventory transactions are immutable');
END;

CREATE TRIGGER inventory_corrections_complete_compensation_link
BEFORE UPDATE ON inventory_corrections
WHEN OLD.compensation_transaction_id IS NULL
BEGIN
  SELECT RAISE(ABORT, 'Correction records are immutable')
  WHERE NEW.original_transaction_id IS NOT OLD.original_transaction_id
    OR NEW.previous_correction_id IS NOT OLD.previous_correction_id
    OR NEW.old_quantity_abs IS NOT OLD.old_quantity_abs
    OR NEW.old_quantity_delta IS NOT OLD.old_quantity_delta
    OR NEW.old_note IS NOT OLD.old_note
    OR NEW.new_quantity_abs IS NOT OLD.new_quantity_abs
    OR NEW.new_quantity_delta IS NOT OLD.new_quantity_delta
    OR NEW.new_note IS NOT OLD.new_note
    OR NEW.reason IS NOT OLD.reason
    OR NEW.created_by IS NOT OLD.created_by
    OR NEW.created_at IS NOT OLD.created_at
    OR NEW.idempotency_key IS NOT OLD.idempotency_key
    OR NEW.compensation_transaction_id IS NULL;

  SELECT RAISE(ABORT, 'Correction compensation link is invalid')
  WHERE NOT EXISTS (
    SELECT 1
    FROM inventory_transactions
    WHERE id = NEW.compensation_transaction_id
      AND correction_id = NEW.id
      AND entry_kind = 'CORRECTION_COMPENSATION'
  );
END;

CREATE TRIGGER inventory_corrections_immutable_update
BEFORE UPDATE ON inventory_corrections
WHEN OLD.compensation_transaction_id IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'Correction records are immutable');
END;

CREATE TRIGGER inventory_corrections_immutable_delete
BEFORE DELETE ON inventory_corrections
BEGIN
  SELECT RAISE(ABORT, 'Correction records are immutable');
END;

PRAGMA foreign_keys = ON;