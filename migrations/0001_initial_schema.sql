PRAGMA foreign_keys = ON;

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('PROVIDER', 'SELLER')),
  display_name TEXT NOT NULL CHECK (length(trim(display_name)) > 0),
  email_normalized TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  password_hash_algorithm TEXT NOT NULL,
  password_hash_parameters TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  failed_login_count INTEGER NOT NULL DEFAULT 0 CHECK (failed_login_count >= 0),
  locked_until TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_login_at TEXT
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  token_hash TEXT NOT NULL UNIQUE,
  csrf_token_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  revoked_at TEXT
);

CREATE TABLE categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  normalized_name TEXT NOT NULL UNIQUE,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE products (
  id TEXT PRIMARY KEY,
  sku TEXT NOT NULL CHECK (length(trim(sku)) > 0),
  normalized_sku TEXT NOT NULL UNIQUE,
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

CREATE TABLE inventory_balances (
  product_id TEXT PRIMARY KEY REFERENCES products(id) ON DELETE RESTRICT,
  quantity_on_hand INTEGER NOT NULL DEFAULT 0 CHECK (quantity_on_hand >= 0),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE inventory_corrections (
  id TEXT PRIMARY KEY,
  original_transaction_id TEXT NOT NULL REFERENCES inventory_transactions(id) ON DELETE RESTRICT,
  previous_correction_id TEXT REFERENCES inventory_corrections(id) ON DELETE RESTRICT,
  old_quantity_abs INTEGER NOT NULL CHECK (old_quantity_abs > 0),
  old_quantity_delta INTEGER NOT NULL CHECK (old_quantity_delta != 0),
  old_note TEXT,
  new_quantity_abs INTEGER NOT NULL CHECK (new_quantity_abs > 0),
  new_quantity_delta INTEGER NOT NULL CHECK (new_quantity_delta != 0),
  new_note TEXT,
  reason TEXT NOT NULL CHECK (length(trim(reason)) > 0),
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  compensation_transaction_id TEXT UNIQUE REFERENCES inventory_transactions(id) ON DELETE RESTRICT,
  idempotency_key TEXT NOT NULL UNIQUE,
  CHECK (old_quantity_abs = abs(old_quantity_delta)),
  CHECK (new_quantity_abs = abs(new_quantity_delta))
);

CREATE TABLE inventory_transactions (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  transaction_type TEXT NOT NULL CHECK (
    transaction_type IN ('ADD', 'SOLD', 'RETURNED', 'LOST', 'EXPIRED', 'ADJUSTMENT')
  ),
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
  CHECK (quantity_abs = abs(quantity_delta)),
  CHECK (
    (transaction_type = 'ADD' AND quantity_delta > 0)
    OR (transaction_type IN ('SOLD', 'RETURNED', 'LOST', 'EXPIRED') AND quantity_delta < 0)
    OR (transaction_type = 'ADJUSTMENT')
  ),
  CHECK (
    (entry_kind = 'ORIGINAL' AND correction_id IS NULL)
    OR (entry_kind = 'CORRECTION_COMPENSATION' AND correction_id IS NOT NULL)
  )
);

CREATE TABLE audit_log (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  occurred_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  old_state TEXT,
  new_state TEXT,
  reason TEXT,
  request_id TEXT,
  metadata TEXT
);

CREATE INDEX idx_sessions_user_expiry
  ON sessions (user_id, expires_at);

CREATE INDEX idx_products_name_active
  ON products (name, is_active);

CREATE INDEX idx_transactions_product_occurred
  ON inventory_transactions (product_id, occurred_at, created_at);

CREATE INDEX idx_transactions_type_occurred
  ON inventory_transactions (transaction_type, occurred_at, created_at);

CREATE INDEX idx_transactions_creator_occurred
  ON inventory_transactions (created_by, occurred_at, created_at);

CREATE INDEX idx_corrections_original_created
  ON inventory_corrections (original_transaction_id, created_at);

CREATE INDEX idx_audit_entity_occurred
  ON audit_log (entity_type, entity_id, occurred_at);

CREATE INDEX idx_audit_actor_occurred
  ON audit_log (actor_user_id, occurred_at);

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

CREATE TRIGGER inventory_transactions_update_balance
AFTER INSERT ON inventory_transactions
BEGIN
  UPDATE inventory_balances
  SET quantity_on_hand = quantity_on_hand + NEW.quantity_delta,
      updated_at = CURRENT_TIMESTAMP
  WHERE product_id = NEW.product_id;

  SELECT RAISE(ABORT, 'Inventory balance update failed')
  WHERE changes() != 1;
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

CREATE TRIGGER audit_log_immutable_update
BEFORE UPDATE ON audit_log
BEGIN
  SELECT RAISE(ABORT, 'Audit records are immutable');
END;

CREATE TRIGGER audit_log_immutable_delete
BEFORE DELETE ON audit_log
BEGIN
  SELECT RAISE(ABORT, 'Audit records are immutable');
END;
