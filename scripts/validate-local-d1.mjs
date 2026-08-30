import { execFileSync } from "node:child_process";
import path from "node:path";

const wranglerScript = path.join(
  process.cwd(),
  "node_modules",
  "wrangler",
  "bin",
  "wrangler.js"
);
const validationDatabase = "stock-keeper-local";
const validationPersistencePath = path.join(
  process.cwd(),
  ".wrangler",
  `schema-validation-${Date.now()}`
);

function runWrangler(argumentsList) {
  return execFileSync(
    process.execPath,
    [
      wranglerScript,
      ...argumentsList,
      "--persist-to",
      validationPersistencePath
    ],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }
  );
}

function executeSql(sql) {
  return runWrangler([
    "d1",
    "execute",
    validationDatabase,
    "--local",
    "--command",
    sql,
    "--json"
  ]);
}

function expectSqlFailure(sql, description) {
  try {
    executeSql(sql);
  } catch (error) {
    if (
      error instanceof Error
      && "status" in error
      && typeof error.status === "number"
      && error.status !== 0
    ) {
      return;
    }
    throw error;
  }

  throw new Error(`Expected SQL failure: ${description}`);
}

function readJsonRows(commandOutput) {
  const parsedOutput = JSON.parse(commandOutput);
  return parsedOutput[0]?.results ?? [];
}

function assertEqual(actualValue, expectedValue, description) {
  if (actualValue !== expectedValue) {
    throw new Error(
      `${description}: expected ${expectedValue}, received ${actualValue}`
    );
  }
}

const warehouseEffectSql = `CASE
  WHEN transaction_type = 'IN_MARKET' THEN -quantity_abs
  WHEN location = 'WAREHOUSE' THEN quantity_delta
  ELSE 0
END`;
const marketEffectSql = `CASE
  WHEN location = 'MARKET' THEN quantity_delta
  ELSE 0
END`;

function readBalances() {
  return readJsonRows(
    executeSql(`
      SELECT quantity_in_stock, quantity_in_market,
        COALESCE((SELECT SUM(${warehouseEffectSql}) FROM inventory_transactions WHERE product_id = 'product-1'), 0) AS warehouse_total,
        COALESCE((SELECT SUM(${marketEffectSql}) FROM inventory_transactions WHERE product_id = 'product-1'), 0) AS market_total
      FROM inventory_balances
      WHERE product_id = 'product-1';
    `)
  );
}

function assertBalances(stock, market, description) {
  const balanceRows = readBalances();
  assertEqual(balanceRows[0]?.quantity_in_stock, stock, `${description} warehouse`);
  assertEqual(balanceRows[0]?.quantity_in_market, market, `${description} market`);
  assertEqual(balanceRows[0]?.warehouse_total, stock, `${description} warehouse ledger`);
  assertEqual(balanceRows[0]?.market_total, market, `${description} market ledger`);
}

runWrangler([
  "d1",
  "migrations",
  "apply",
  validationDatabase,
  "--local"
]);

executeSql(`
  INSERT INTO users (
    id, role, display_name, email_normalized, password_hash,
    password_hash_algorithm, password_hash_parameters
  ) VALUES ('user-1', 'PROVIDER', 'Provider', 'provider@example.test', 'hash', 'PBKDF2', '{}');
  INSERT INTO categories (id, name, normalized_name)
  VALUES ('category-1', 'Clothes', 'clothes');
  INSERT INTO products (
    id, name, category_id, created_by, updated_by
  ) VALUES ('product-1', 'T-Shirt', 'category-1', 'user-1', 'user-1');
`);

assertBalances(0, 0, "new product balances");

executeSql(`
  INSERT INTO inventory_transactions (
    id, product_id, transaction_type, location, quantity_abs, quantity_delta,
    occurred_at, created_by, note, idempotency_key
  ) VALUES ('transaction-1', 'product-1', 'IN_STOCK', 'WAREHOUSE', 20, 20, '2026-08-09T10:00:00Z', 'user-1', 'Initial stock', 'request-1');
`);

assertBalances(20, 0, "initial in-stock");

expectSqlFailure(
  `
    INSERT INTO inventory_transactions (
      id, product_id, transaction_type, location, quantity_abs, quantity_delta,
      occurred_at, created_by, idempotency_key
    ) VALUES ('transaction-too-large', 'product-1', 'SOLD', 'MARKET', 21, -21, '2026-08-09T10:01:00Z', 'user-1', 'request-too-large');
  `,
  "negative market inventory guard"
);

executeSql(`
  INSERT INTO inventory_transactions (
    id, product_id, transaction_type, location, quantity_abs, quantity_delta,
    occurred_at, created_by, idempotency_key
  ) VALUES ('transaction-2', 'product-1', 'IN_MARKET', 'MARKET', 5, 5, '2026-08-09T10:02:00Z', 'user-1', 'request-2');
`);

assertBalances(15, 5, "after in-market transfer");

executeSql(`
  INSERT INTO inventory_transactions (
    id, product_id, transaction_type, location, quantity_abs, quantity_delta,
    occurred_at, created_by, idempotency_key
  ) VALUES ('transaction-3', 'product-1', 'SOLD', 'MARKET', 3, -3, '2026-08-09T10:02:30Z', 'user-1', 'request-3');
`);

assertBalances(15, 2, "after market sale");

expectSqlFailure(
  `
    INSERT INTO inventory_transactions (
      id, product_id, transaction_type, location, quantity_abs, quantity_delta,
      occurred_at, created_by, idempotency_key
    ) VALUES ('transaction-transfer-too-large', 'product-1', 'IN_MARKET', 'MARKET', 16, 16, '2026-08-09T10:02:45Z', 'user-1', 'request-transfer-too-large');
  `,
  "insufficient warehouse for in-market transfer"
);

expectSqlFailure(
  `
    INSERT INTO users (
      id, role, display_name, email_normalized, password_hash,
      password_hash_algorithm, password_hash_parameters
    ) VALUES ('user-duplicate-role', 'PROVIDER', 'Another Provider', 'another-provider@example.test', 'hash', 'PBKDF2', '{}');
  `,
  "one user per role"
);

expectSqlFailure(
  `
    INSERT INTO sessions (
      id, user_id, token_hash, csrf_token_hash, expires_at
    ) VALUES ('session-missing-user', 'missing-user', 'token-hash', 'csrf-hash', '2026-08-10T10:00:00Z');
  `,
  "foreign-key enforcement"
);

executeSql(
  "UPDATE inventory_balances SET quantity_in_stock = 999 WHERE product_id = 'product-1';"
);
expectSqlFailure(
  `
    INSERT INTO inventory_transactions (
      id, product_id, transaction_type, location, quantity_abs, quantity_delta,
      occurred_at, created_by, idempotency_key
    ) VALUES ('transaction-inconsistent', 'product-1', 'IN_STOCK', 'WAREHOUSE', 1, 1, '2026-08-09T10:03:00Z', 'user-1', 'request-inconsistent');
  `,
  "balance reconciliation guard"
);
executeSql(
  "UPDATE inventory_balances SET quantity_in_stock = 15 WHERE product_id = 'product-1';"
);

expectSqlFailure(
  "UPDATE inventory_transactions SET note = 'changed' WHERE id = 'transaction-1';",
  "ledger immutability"
);
expectSqlFailure(
  "DELETE FROM inventory_transactions WHERE id = 'transaction-1';",
  "ledger delete protection"
);
expectSqlFailure(
  `
    INSERT INTO inventory_transactions (
      id, product_id, transaction_type, location, quantity_abs, quantity_delta,
      occurred_at, created_by, idempotency_key
    ) VALUES ('transaction-duplicate', 'product-1', 'IN_STOCK', 'WAREHOUSE', 1, 1, '2026-08-09T10:03:30Z', 'user-1', 'request-3');
  `,
  "idempotency uniqueness"
);

executeSql(`
  INSERT INTO inventory_corrections (
    id, original_transaction_id, old_quantity_abs, old_quantity_delta,
    old_note, new_quantity_abs, new_quantity_delta, new_note,
    reason, created_by, idempotency_key
  ) VALUES (
    'correction-1', 'transaction-1', 20, 20, 'Initial stock',
    15, 15, 'Corrected stock', 'Counted five fewer items', 'user-1', 'correction-request-1'
  );
  INSERT INTO inventory_transactions (
    id, product_id, transaction_type, location, quantity_abs, quantity_delta,
    occurred_at, created_by, note, entry_kind, correction_id, idempotency_key
  ) VALUES (
    'transaction-compensation-1', 'product-1', 'ADJUSTMENT', 'WAREHOUSE', 5, -5,
    '2026-08-09T10:04:00Z', 'user-1', 'Correction compensation',
    'CORRECTION_COMPENSATION', 'correction-1', 'correction-request-1-transaction'
  );
  UPDATE inventory_corrections
  SET compensation_transaction_id = 'transaction-compensation-1'
  WHERE id = 'correction-1';
`);

assertBalances(10, 2, "corrected in-stock");
const compensationRows = readJsonRows(
  executeSql(`
    SELECT compensation_transaction_id
    FROM inventory_corrections
    WHERE id = 'correction-1';
  `)
);
assertEqual(
  compensationRows[0]?.compensation_transaction_id,
  "transaction-compensation-1",
  "compensation link"
);

executeSql(`
  INSERT INTO inventory_corrections (
    id, original_transaction_id, previous_correction_id,
    old_quantity_abs, old_quantity_delta, old_note,
    new_quantity_abs, new_quantity_delta, new_note,
    reason, created_by, idempotency_key
  ) VALUES (
    'correction-2', 'transaction-1', 'correction-1',
    15, 15, 'Corrected stock',
    18, 18, 'Recounted stock',
    'Second physical recount', 'user-1', 'correction-request-2'
  );
  INSERT INTO inventory_transactions (
    id, product_id, transaction_type, location, quantity_abs, quantity_delta,
    occurred_at, created_by, note, entry_kind, correction_id, idempotency_key
  ) VALUES (
    'transaction-compensation-2', 'product-1', 'ADJUSTMENT', 'WAREHOUSE', 3, 3,
    '2026-08-09T10:05:00Z', 'user-1', 'Correction compensation',
    'CORRECTION_COMPENSATION', 'correction-2', 'correction-request-2-transaction'
  );
  UPDATE inventory_corrections
  SET compensation_transaction_id = 'transaction-compensation-2'
  WHERE id = 'correction-2';
`);

assertBalances(13, 2, "chained corrected in-stock");
const chainRows = readJsonRows(
  executeSql(`
    SELECT previous_correction_id
    FROM inventory_corrections
    WHERE id = 'correction-2';
  `)
);
assertEqual(chainRows[0]?.previous_correction_id, "correction-1", "correction chain link");

const correctionHistoryRows = readJsonRows(
  executeSql(`
    SELECT inventory_corrections.id,
      inventory_corrections.previous_correction_id,
      inventory_corrections.new_quantity_abs,
      inventory_corrections.reason,
      users.display_name AS created_by_display_name,
      inventory_corrections.compensation_transaction_id
    FROM inventory_corrections
    JOIN users ON users.id = inventory_corrections.created_by
    WHERE inventory_corrections.original_transaction_id = 'transaction-1'
    ORDER BY inventory_corrections.created_at DESC, inventory_corrections.id DESC;
  `)
);
assertEqual(correctionHistoryRows.length, 2, "correction history count");
assertEqual(correctionHistoryRows[0]?.id, "correction-2", "latest correction first");
assertEqual(
  correctionHistoryRows[0]?.previous_correction_id,
  "correction-1",
  "latest correction previous link"
);
assertEqual(correctionHistoryRows[0]?.new_quantity_abs, 18, "latest corrected quantity");
assertEqual(correctionHistoryRows[0]?.created_by_display_name, "Provider", "correction actor display name");
assertEqual(
  correctionHistoryRows[0]?.compensation_transaction_id,
  "transaction-compensation-2",
  "latest compensation link"
);
assertEqual(correctionHistoryRows[1]?.reason, "Counted five fewer items", "prior correction reason");

expectSqlFailure(
  "UPDATE inventory_corrections SET reason = 'changed' WHERE id = 'correction-1';",
  "correction immutability"
);

executeSql(`
  INSERT INTO audit_log (id, actor_user_id, action, entity_type, entity_id)
  VALUES ('audit-1', 'user-1', 'CREATE', 'PRODUCT', 'product-1');
`);
expectSqlFailure(
  "UPDATE audit_log SET action = 'UPDATE' WHERE id = 'audit-1';",
  "audit immutability"
);
expectSqlFailure(
  "DELETE FROM audit_log WHERE id = 'audit-1';",
  "audit delete protection"
);

executeSql(`
  INSERT INTO inventory_transactions (
    id, product_id, transaction_type, location, quantity_abs, quantity_delta,
    occurred_at, created_by, note, idempotency_key
  ) VALUES ('transaction-returned', 'product-1', 'RETURNED', 'MARKET', 1, 1, '2026-08-09T10:06:00Z', 'user-1', 'Market return', 'request-returned');
`);
assertBalances(13, 3, "returned adds to market");

executeSql(`
  INSERT INTO inventory_transactions (
    id, product_id, transaction_type, location, quantity_abs, quantity_delta,
    occurred_at, created_by, note, idempotency_key, expires_at
  ) VALUES ('transaction-expiry', 'product-1', 'IN_STOCK', 'WAREHOUSE', 1, 1, '2026-08-09T10:07:00Z', 'user-1', 'Dated stock', 'request-expiry', '2026-12-31');
`);
assertBalances(14, 3, "optional expires_at accepted");

expectSqlFailure(
  `
    INSERT INTO inventory_transactions (
      id, product_id, transaction_type, location, quantity_abs, quantity_delta,
      occurred_at, created_by, idempotency_key
    ) VALUES ('transaction-legacy-add', 'product-1', 'ADD', 'WAREHOUSE', 1, 1, '2026-08-09T10:08:00Z', 'user-1', 'request-legacy-add');
  `,
  "legacy ADD type rejected"
);

console.log(`Local D1 schema validation passed for ${validationDatabase}`);
