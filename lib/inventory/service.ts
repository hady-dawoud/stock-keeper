import { parseAppDate, parseAppDateTime } from "@/lib/timezone";

export const INVENTORY_TRANSACTION_TYPES = [
  "IN_STOCK",
  "IN_MARKET",
  "SOLD",
  "RETURNED",
  "LOST",
  "EXPIRED",
  "ADJUSTMENT"
] as const;

export const INVENTORY_LOCATIONS = [
  "WAREHOUSE",
  "MARKET"
] as const;

export type InventoryTransactionType = typeof INVENTORY_TRANSACTION_TYPES[number];
export type InventoryLocation = typeof INVENTORY_LOCATIONS[number];

export type InventoryTransactionInput = {
  productId: string;
  transactionType: string;
  quantity: string;
  adjustmentDirection: string;
  location: string;
  expiresAt: string;
  occurredAt: string;
  note: string;
  idempotencyKey: string;
};

export type InventoryProduct = {
  id: string;
  name: string;
  quantityInStock: number;
  quantityInMarket: number;
  quantityOnHand: number;
};

export type InventoryTransaction = {
  id: string;
  productId: string;
  productName: string;
  transactionType: InventoryTransactionType;
  location: InventoryLocation;
  entryKind: "ORIGINAL" | "CORRECTION_COMPENSATION";
  quantityAbs: number;
  quantityDelta: number;
  occurredAt: string;
  createdAt: string;
  note: string | null;
  expiresAt: string | null;
  currentQuantityAbs: number;
  currentQuantityDelta: number;
  currentNote: string | null;
  hasCorrection: boolean;
  correctionHistory: InventoryCorrectionHistory[];
};

export type InventoryCorrectionHistory = {
  id: string;
  previousCorrectionId: string | null;
  oldQuantityAbs: number;
  oldQuantityDelta: number;
  oldNote: string | null;
  newQuantityAbs: number;
  newQuantityDelta: number;
  newNote: string | null;
  reason: string;
  createdByDisplayName: string;
  createdAt: string;
  compensationTransactionId: string | null;
};

export type InventoryCorrectionInput = {
  transactionId: string;
  quantity: string;
  note: string;
  reason: string;
  idempotencyKey: string;
};

export class InventoryValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InventoryValidationError";
  }
}

type ProductRow = {
  id: string;
  name: string;
  quantity_in_stock: number;
  quantity_in_market: number;
};

type TransactionRow = {
  id: string;
  product_id: string;
  product_name: string;
  transaction_type: InventoryTransactionType;
  location: InventoryLocation;
  entry_kind: "ORIGINAL" | "CORRECTION_COMPENSATION";
  quantity_abs: number;
  quantity_delta: number;
  occurred_at: string;
  created_at: string;
  note: string | null;
  expires_at: string | null;
  latest_correction_id: string | null;
  current_quantity_abs: number;
  current_quantity_delta: number;
  current_note: string | null;
};

type CorrectionHistoryRow = {
  id: string;
  original_transaction_id: string;
  previous_correction_id: string | null;
  old_quantity_abs: number;
  old_quantity_delta: number;
  old_note: string | null;
  new_quantity_abs: number;
  new_quantity_delta: number;
  new_note: string | null;
  reason: string;
  created_by_display_name: string;
  created_at: string;
  compensation_transaction_id: string | null;
};

type ExistingTransactionRow = {
  id: string;
  product_id: string;
  transaction_type: InventoryTransactionType;
  location: InventoryLocation;
  quantity_abs: number;
  quantity_delta: number;
  occurred_at: string;
  note: string | null;
  expires_at: string | null;
};

type ExistingCorrectionRow = {
  id: string;
  original_transaction_id: string;
  new_quantity_abs: number;
  new_note: string | null;
  reason: string;
};

type CorrectionTargetRow = {
  id: string;
  product_id: string;
  transaction_type: InventoryTransactionType;
  location: InventoryLocation;
  latest_correction_id: string | null;
  current_quantity_abs: number;
  current_quantity_delta: number;
  current_note: string | null;
};

type EffectRow = {
  transactionType: InventoryTransactionType;
  location: InventoryLocation;
  quantityAbs: number;
  quantityDelta: number;
};

function warehouseEffect(row: EffectRow) {
  if (row.transactionType === "IN_MARKET") {
    return -row.quantityAbs;
  }

  if (row.location === "WAREHOUSE") {
    return row.quantityDelta;
  }

  return 0;
}

function marketEffect(row: EffectRow) {
  return row.location === "MARKET" ? row.quantityDelta : 0;
}

function validateText(value: string, label: string, maximumLength: number) {
  const trimmedValue = value.trim();

  if (trimmedValue.length === 0) {
    throw new InventoryValidationError(`${label} is required.`);
  }

  if (trimmedValue.length > maximumLength) {
    throw new InventoryValidationError(`${label} is too long.`);
  }

  return trimmedValue;
}

function parseQuantity(quantity: string) {
  const parsedQuantity = Number(quantity);

  if (!Number.isSafeInteger(parsedQuantity) || parsedQuantity <= 0) {
    throw new InventoryValidationError("Quantity must be a positive whole number.");
  }

  return parsedQuantity;
}

function parseTransactionType(transactionType: string): InventoryTransactionType {
  if ((INVENTORY_TRANSACTION_TYPES as readonly string[]).includes(transactionType)) {
    return transactionType as InventoryTransactionType;
  }

  throw new InventoryValidationError("Choose a valid transaction type.");
}

function parseLocation(location: string): InventoryLocation {
  if ((INVENTORY_LOCATIONS as readonly string[]).includes(location)) {
    return location as InventoryLocation;
  }

  throw new InventoryValidationError("Choose a location.");
}

function resolveLocation(transactionType: InventoryTransactionType, locationInput: string): InventoryLocation {
  if (transactionType === "IN_STOCK") {
    return "WAREHOUSE";
  }

  if (transactionType === "IN_MARKET" || transactionType === "SOLD" || transactionType === "RETURNED") {
    return "MARKET";
  }

  return parseLocation(locationInput);
}

function parseOccurredAt(occurredAt: string) {
  try {
    return parseAppDateTime(occurredAt);
  } catch (error) {
    if (error instanceof Error && error.message === "Enter a valid transaction date.") {
      throw new InventoryValidationError(error.message);
    }
    throw error;
  }
}

function parseExpiresAt(expiresAt: string) {
  const trimmedValue = expiresAt.trim();

  if (trimmedValue.length === 0) {
    return null;
  }

  try {
    return parseAppDate(trimmedValue);
  } catch (error) {
    if (error instanceof Error && error.message === "Enter a valid expiry date.") {
      throw new InventoryValidationError(error.message);
    }
    throw error;
  }
}

function resolveQuantityDelta(
  transactionType: InventoryTransactionType,
  quantity: number,
  adjustmentDirection: string
) {
  if (transactionType === "IN_STOCK" || transactionType === "IN_MARKET" || transactionType === "RETURNED") {
    return quantity;
  }

  if (transactionType === "ADJUSTMENT") {
    if (adjustmentDirection === "increase") {
      return quantity;
    }
    if (adjustmentDirection === "decrease") {
      return -quantity;
    }
    throw new InventoryValidationError("Choose an adjustment direction.");
  }

  return -quantity;
}

function normalizeInput(input: InventoryTransactionInput) {
  const transactionType = parseTransactionType(input.transactionType);
  const quantity = parseQuantity(input.quantity);
  const quantityDelta = resolveQuantityDelta(transactionType, quantity, input.adjustmentDirection);
  const location = resolveLocation(transactionType, input.location);

  return {
    productId: validateText(input.productId, "Product", 100),
    transactionType,
    location,
    quantityAbs: quantity,
    quantityDelta,
    occurredAt: parseOccurredAt(input.occurredAt),
    expiresAt: parseExpiresAt(input.expiresAt),
    note: input.note.trim().length > 0 ? validateText(input.note, "Note", 2_000) : null,
    idempotencyKey: validateText(input.idempotencyKey, "Idempotency key", 160)
  };
}

function normalizeCorrectionInput(input: InventoryCorrectionInput) {
  return {
    transactionId: validateText(input.transactionId, "Transaction", 100),
    quantityAbs: parseQuantity(input.quantity),
    note: input.note.trim().length > 0 ? validateText(input.note, "Note", 2_000) : null,
    reason: validateText(input.reason, "Correction reason", 1_000),
    idempotencyKey: validateText(input.idempotencyKey, "Idempotency key", 160)
  };
}

function mapProduct(row: ProductRow): InventoryProduct {
  return {
    id: row.id,
    name: row.name,
    quantityInStock: row.quantity_in_stock,
    quantityInMarket: row.quantity_in_market,
    quantityOnHand: row.quantity_in_stock + row.quantity_in_market
  };
}

function mapCorrectionHistory(row: CorrectionHistoryRow): InventoryCorrectionHistory {
  return {
    id: row.id,
    previousCorrectionId: row.previous_correction_id,
    oldQuantityAbs: row.old_quantity_abs,
    oldQuantityDelta: row.old_quantity_delta,
    oldNote: row.old_note,
    newQuantityAbs: row.new_quantity_abs,
    newQuantityDelta: row.new_quantity_delta,
    newNote: row.new_note,
    reason: row.reason,
    createdByDisplayName: row.created_by_display_name,
    createdAt: row.created_at,
    compensationTransactionId: row.compensation_transaction_id
  };
}

function mapTransaction(
  row: TransactionRow,
  correctionHistory: InventoryCorrectionHistory[]
): InventoryTransaction {
  return {
    id: row.id,
    productId: row.product_id,
    productName: row.product_name,
    transactionType: row.transaction_type,
    location: row.location,
    entryKind: row.entry_kind,
    quantityAbs: row.quantity_abs,
    quantityDelta: row.quantity_delta,
    occurredAt: row.occurred_at,
    createdAt: row.created_at,
    note: row.note,
    expiresAt: row.expires_at,
    currentQuantityAbs: row.current_quantity_abs,
    currentQuantityDelta: row.current_quantity_delta,
    currentNote: row.current_note,
    hasCorrection: row.latest_correction_id !== null,
    correctionHistory
  };
}

function auditStatement(db: D1Database, actorUserId: string, transactionId: string, state: unknown) {
  return db.prepare(
    `INSERT INTO audit_log
     (id, actor_user_id, action, entity_type, entity_id, new_state)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).bind(
    crypto.randomUUID(),
    actorUserId,
    "INVENTORY_TRANSACTION_CREATED",
    "INVENTORY_TRANSACTION",
    transactionId,
    JSON.stringify(state)
  );
}

function correctionAuditStatement(
  db: D1Database,
  actorUserId: string,
  transactionId: string,
  oldState: unknown,
  newState: unknown,
  reason: string
) {
  return db.prepare(
    `INSERT INTO audit_log
     (id, actor_user_id, action, entity_type, entity_id, old_state, new_state, reason)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    crypto.randomUUID(),
    actorUserId,
    "INVENTORY_TRANSACTION_CORRECTED",
    "INVENTORY_TRANSACTION",
    transactionId,
    JSON.stringify(oldState),
    JSON.stringify(newState),
    reason
  );
}

function matchesExistingTransaction(
  existingTransaction: ExistingTransactionRow,
  normalizedInput: ReturnType<typeof normalizeInput>
) {
  return existingTransaction.product_id === normalizedInput.productId
    && existingTransaction.transaction_type === normalizedInput.transactionType
    && existingTransaction.location === normalizedInput.location
    && existingTransaction.quantity_abs === normalizedInput.quantityAbs
    && existingTransaction.quantity_delta === normalizedInput.quantityDelta
    && existingTransaction.occurred_at === normalizedInput.occurredAt
    && existingTransaction.note === normalizedInput.note
    && (existingTransaction.expires_at ?? null) === (normalizedInput.expiresAt ?? null);
}

async function findExistingTransaction(db: D1Database, idempotencyKey: string) {
  return db.prepare(
    `SELECT id, product_id, transaction_type, location, quantity_abs, quantity_delta,
            occurred_at, note, expires_at
     FROM inventory_transactions
     WHERE idempotency_key = ?`
  ).bind(idempotencyKey).first<ExistingTransactionRow>();
}

async function findExistingCorrection(db: D1Database, idempotencyKey: string) {
  return db.prepare(
    `SELECT id, original_transaction_id, new_quantity_abs, new_note, reason
     FROM inventory_corrections
     WHERE idempotency_key = ?`
  ).bind(idempotencyKey).first<ExistingCorrectionRow>();
}

async function findCorrectionTarget(db: D1Database, transactionId: string) {
  return db.prepare(
    `SELECT original_transaction.id, original_transaction.product_id,
            original_transaction.transaction_type, original_transaction.location,
            latest_correction.id AS latest_correction_id,
            CASE WHEN latest_correction.id IS NULL
              THEN original_transaction.quantity_abs
              ELSE latest_correction.new_quantity_abs
            END AS current_quantity_abs,
            CASE WHEN latest_correction.id IS NULL
              THEN original_transaction.quantity_delta
              ELSE latest_correction.new_quantity_delta
            END AS current_quantity_delta,
            CASE WHEN latest_correction.id IS NULL
              THEN original_transaction.note
              ELSE latest_correction.new_note
            END AS current_note
     FROM inventory_transactions AS original_transaction
     LEFT JOIN inventory_corrections AS latest_correction
       ON latest_correction.id = (
         SELECT correction.id
         FROM inventory_corrections AS correction
         WHERE correction.original_transaction_id = original_transaction.id
         ORDER BY correction.created_at DESC, correction.id DESC
         LIMIT 1
       )
     WHERE original_transaction.id = ?
       AND original_transaction.entry_kind = 'ORIGINAL'`
  ).bind(transactionId).first<CorrectionTargetRow>();
}

function matchesExistingCorrection(
  existingCorrection: ExistingCorrectionRow,
  normalizedInput: ReturnType<typeof normalizeCorrectionInput>
) {
  return existingCorrection.original_transaction_id === normalizedInput.transactionId
    && existingCorrection.new_quantity_abs === normalizedInput.quantityAbs
    && existingCorrection.new_note === normalizedInput.note
    && existingCorrection.reason === normalizedInput.reason;
}

async function validateProductAndBalance(
  db: D1Database,
  productId: string,
  effect: EffectRow
) {
  const product = await db.prepare(
    `SELECT products.id, products.is_active,
            inventory_balances.quantity_in_stock, inventory_balances.quantity_in_market
     FROM products
     JOIN inventory_balances ON inventory_balances.product_id = products.id
     WHERE products.id = ?`
  ).bind(productId).first<{
    id: string;
    is_active: number;
    quantity_in_stock: number;
    quantity_in_market: number;
  }>();

  if (!product || product.is_active !== 1) {
    throw new InventoryValidationError("Choose an active product.");
  }

  const nextWarehouse = product.quantity_in_stock + warehouseEffect(effect);
  const nextMarket = product.quantity_in_market + marketEffect(effect);

  if (effect.transactionType === "IN_MARKET" && product.quantity_in_stock < effect.quantityAbs) {
    throw new InventoryValidationError("This transaction would make stock negative.");
  }

  if (nextMarket < 0) {
    throw new InventoryValidationError("This transaction would make stock negative.");
  }

  if (effect.transactionType !== "IN_MARKET" && nextWarehouse < 0) {
    throw new InventoryValidationError("This transaction would make stock negative.");
  }
}

function transactionState(
  normalizedInput: ReturnType<typeof normalizeInput>,
  transactionId: string,
  actorUserId: string
) {
  return {
    id: transactionId,
    productId: normalizedInput.productId,
    transactionType: normalizedInput.transactionType,
    location: normalizedInput.location,
    quantityAbs: normalizedInput.quantityAbs,
    quantityDelta: normalizedInput.quantityDelta,
    occurredAt: normalizedInput.occurredAt,
    expiresAt: normalizedInput.expiresAt,
    createdBy: actorUserId,
    note: normalizedInput.note
  };
}

function compensationInsert(
  db: D1Database,
  compensationTransactionId: string,
  productId: string,
  location: InventoryLocation,
  quantityDelta: number,
  actorUserId: string,
  note: string,
  correctionId: string,
  idempotencyKey: string
) {
  return db.prepare(
    `INSERT INTO inventory_transactions
     (id, product_id, transaction_type, location, quantity_abs, quantity_delta,
      occurred_at, created_by, note, entry_kind, correction_id, idempotency_key, expires_at)
     VALUES (?, ?, 'ADJUSTMENT', ?, ?, ?, ?, ?, ?, 'CORRECTION_COMPENSATION', ?, ?, NULL)`
  ).bind(
    compensationTransactionId,
    productId,
    location,
    Math.abs(quantityDelta),
    quantityDelta,
    new Date().toISOString(),
    actorUserId,
    note,
    correctionId,
    idempotencyKey
  );
}

export async function getInventory(db: D1Database) {
  const [productResult, transactionResult, correctionResult] = await Promise.all([
    db.prepare(
      `SELECT products.id, products.name,
              inventory_balances.quantity_in_stock, inventory_balances.quantity_in_market
       FROM products
       JOIN inventory_balances ON inventory_balances.product_id = products.id
       WHERE products.is_active = 1
       ORDER BY products.name`
    ).all<ProductRow>(),
    db.prepare(
      `SELECT inventory_transactions.id, inventory_transactions.product_id,
              products.name AS product_name,
              inventory_transactions.transaction_type, inventory_transactions.location,
              inventory_transactions.entry_kind,
              inventory_transactions.quantity_abs, inventory_transactions.quantity_delta,
              inventory_transactions.occurred_at, inventory_transactions.created_at,
              inventory_transactions.note, inventory_transactions.expires_at,
              latest_correction.id AS latest_correction_id,
              CASE WHEN latest_correction.id IS NULL
                THEN inventory_transactions.quantity_abs
                ELSE latest_correction.new_quantity_abs
              END AS current_quantity_abs,
              CASE WHEN latest_correction.id IS NULL
                THEN inventory_transactions.quantity_delta
                ELSE latest_correction.new_quantity_delta
              END AS current_quantity_delta,
              CASE WHEN latest_correction.id IS NULL
                THEN inventory_transactions.note
                ELSE latest_correction.new_note
              END AS current_note
       FROM inventory_transactions
       JOIN products ON products.id = inventory_transactions.product_id
       LEFT JOIN inventory_corrections AS latest_correction
         ON latest_correction.id = (
           SELECT correction.id
           FROM inventory_corrections AS correction
           WHERE correction.original_transaction_id = inventory_transactions.id
           ORDER BY correction.created_at DESC, correction.id DESC
           LIMIT 1
         )
       ORDER BY inventory_transactions.occurred_at DESC, inventory_transactions.created_at DESC
       LIMIT 100`
    ).all<TransactionRow>(),
    db.prepare(
      `SELECT inventory_corrections.id, inventory_corrections.original_transaction_id,
              inventory_corrections.previous_correction_id,
              inventory_corrections.old_quantity_abs, inventory_corrections.old_quantity_delta,
              inventory_corrections.old_note, inventory_corrections.new_quantity_abs,
              inventory_corrections.new_quantity_delta, inventory_corrections.new_note,
              inventory_corrections.reason, inventory_corrections.created_at,
              users.display_name AS created_by_display_name,
              inventory_corrections.compensation_transaction_id
       FROM inventory_corrections
       JOIN users ON users.id = inventory_corrections.created_by
       WHERE inventory_corrections.original_transaction_id IN (
         SELECT id
         FROM inventory_transactions
         ORDER BY occurred_at DESC, created_at DESC
         LIMIT 100
       )
       ORDER BY inventory_corrections.original_transaction_id,
                inventory_corrections.created_at DESC, inventory_corrections.id DESC`
    ).all<CorrectionHistoryRow>()
  ]);

  const correctionHistoryByTransactionId = new Map<string, InventoryCorrectionHistory[]>();
  for (const correctionRow of correctionResult.results) {
    const history = correctionHistoryByTransactionId.get(correctionRow.original_transaction_id) ?? [];
    history.push(mapCorrectionHistory(correctionRow));
    correctionHistoryByTransactionId.set(correctionRow.original_transaction_id, history);
  }

  return {
    products: productResult.results.map(mapProduct),
    transactions: transactionResult.results.map((transactionRow) => mapTransaction(
      transactionRow,
      correctionHistoryByTransactionId.get(transactionRow.id) ?? []
    ))
  };
}

export async function createInventoryTransaction(
  db: D1Database,
  actorUserId: string,
  input: InventoryTransactionInput
) {
  const normalizedInput = normalizeInput(input);
  const existingTransaction = await findExistingTransaction(db, normalizedInput.idempotencyKey);

  if (existingTransaction) {
    if (!matchesExistingTransaction(existingTransaction, normalizedInput)) {
      throw new InventoryValidationError("That idempotency key was already used for another transaction.");
    }
    return existingTransaction.id;
  }

  await validateProductAndBalance(db, normalizedInput.productId, {
    transactionType: normalizedInput.transactionType,
    location: normalizedInput.location,
    quantityAbs: normalizedInput.quantityAbs,
    quantityDelta: normalizedInput.quantityDelta
  });
  const transactionId = crypto.randomUUID();
  const state = transactionState(normalizedInput, transactionId, actorUserId);

  try {
    await db.batch([
      db.prepare(
        `INSERT INTO inventory_transactions
         (id, product_id, transaction_type, location, quantity_abs, quantity_delta,
          occurred_at, created_by, note, idempotency_key, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        transactionId,
        normalizedInput.productId,
        normalizedInput.transactionType,
        normalizedInput.location,
        normalizedInput.quantityAbs,
        normalizedInput.quantityDelta,
        normalizedInput.occurredAt,
        actorUserId,
        normalizedInput.note,
        normalizedInput.idempotencyKey,
        normalizedInput.expiresAt
      ),
      auditStatement(db, actorUserId, transactionId, state)
    ]);
  } catch (error) {
    if (error instanceof Error && error.message.includes("Inventory quantity cannot become negative")) {
      throw new InventoryValidationError("This transaction would make stock negative.");
    }
    throw error;
  }

  return transactionId;
}

export async function createInventoryCorrection(
  db: D1Database,
  actorUserId: string,
  input: InventoryCorrectionInput
) {
  const normalizedInput = normalizeCorrectionInput(input);
  const existingCorrection = await findExistingCorrection(db, normalizedInput.idempotencyKey);

  if (existingCorrection) {
    if (!matchesExistingCorrection(existingCorrection, normalizedInput)) {
      throw new InventoryValidationError("That idempotency key was already used for another correction.");
    }
    return existingCorrection.id;
  }

  const target = await findCorrectionTarget(db, normalizedInput.transactionId);

  if (!target) {
    throw new InventoryValidationError("Choose an original inventory transaction to correct.");
  }

  const newQuantityDelta = target.current_quantity_delta < 0
    ? -normalizedInput.quantityAbs
    : normalizedInput.quantityAbs;
  const compensationDelta = newQuantityDelta - target.current_quantity_delta;

  if (compensationDelta === 0) {
    throw new InventoryValidationError("Correction must change the quantity; note-only corrections are not supported.");
  }

  const balance = await db.prepare(
    `SELECT quantity_in_stock, quantity_in_market
     FROM inventory_balances
     WHERE product_id = ?`
  ).bind(target.product_id).first<{ quantity_in_stock: number; quantity_in_market: number }>();

  const primaryEffect: EffectRow = {
    transactionType: "ADJUSTMENT",
    location: target.location,
    quantityAbs: Math.abs(compensationDelta),
    quantityDelta: compensationDelta
  };
  const warehouseCompensationDelta = target.transaction_type === "IN_MARKET"
    ? -compensationDelta
    : 0;
  const warehouseCompensationEffect: EffectRow = {
    transactionType: "ADJUSTMENT",
    location: "WAREHOUSE",
    quantityAbs: Math.abs(warehouseCompensationDelta),
    quantityDelta: warehouseCompensationDelta
  };
  const nextWarehouse = (balance?.quantity_in_stock ?? 0)
    + warehouseEffect(primaryEffect)
    + (target.transaction_type === "IN_MARKET" ? warehouseEffect(warehouseCompensationEffect) : 0);
  const nextMarket = (balance?.quantity_in_market ?? 0)
    + marketEffect(primaryEffect);

  if (!balance || nextWarehouse < 0 || nextMarket < 0) {
    throw new InventoryValidationError("This correction would make stock negative.");
  }

  const correctionId = crypto.randomUUID();
  const compensationTransactionId = crypto.randomUUID();
  const warehouseCompensationTransactionId = crypto.randomUUID();
  const compensationNote = `Correction: ${normalizedInput.reason}`;
  const oldState = {
    quantityAbs: target.current_quantity_abs,
    quantityDelta: target.current_quantity_delta,
    note: target.current_note
  };
  const newState = {
    quantityAbs: normalizedInput.quantityAbs,
    quantityDelta: newQuantityDelta,
    note: normalizedInput.note,
    correctionId,
    compensationTransactionId
  };

  const statements = [
    db.prepare(
      `INSERT INTO inventory_corrections
       (id, original_transaction_id, previous_correction_id,
        old_quantity_abs, old_quantity_delta, old_note,
        new_quantity_abs, new_quantity_delta, new_note, reason,
        created_by, compensation_transaction_id, idempotency_key)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`
    ).bind(
      correctionId,
      normalizedInput.transactionId,
      target.latest_correction_id,
      target.current_quantity_abs,
      target.current_quantity_delta,
      target.current_note,
      normalizedInput.quantityAbs,
      newQuantityDelta,
      normalizedInput.note,
      normalizedInput.reason,
      actorUserId,
      normalizedInput.idempotencyKey
    ),
    compensationInsert(
      db,
      compensationTransactionId,
      target.product_id,
      target.location,
      compensationDelta,
      actorUserId,
      compensationNote,
      correctionId,
      `correction:${correctionId}`
    )
  ];

  if (target.transaction_type === "IN_MARKET") {
    statements.push(compensationInsert(
      db,
      warehouseCompensationTransactionId,
      target.product_id,
      "WAREHOUSE",
      warehouseCompensationDelta,
      actorUserId,
      compensationNote,
      correctionId,
      `correction:${correctionId}:warehouse`
    ));
  }

  statements.push(
    db.prepare(
      `UPDATE inventory_corrections
       SET compensation_transaction_id = ?
       WHERE id = ?`
    ).bind(compensationTransactionId, correctionId),
    correctionAuditStatement(
      db,
      actorUserId,
      normalizedInput.transactionId,
      oldState,
      newState,
      normalizedInput.reason
    )
  );

  try {
    await db.batch(statements);
  } catch (error) {
    if (error instanceof Error && error.message.includes("Inventory quantity cannot become negative")) {
      throw new InventoryValidationError("This correction would make stock negative.");
    }
    throw error;
  }

  return correctionId;
}
