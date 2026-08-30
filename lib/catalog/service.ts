export type CatalogCategory = {
  id: string;
  name: string;
};

export type CatalogProduct = {
  id: string;
  name: string;
  categoryId: string;
  categoryName: string;
  description: string | null;
};

export class CatalogValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CatalogValidationError";
  }
}

type CategoryRow = {
  id: string;
  name: string;
};

type ProductRow = {
  id: string;
  name: string;
  category_id: string;
  category_name: string;
  description: string | null;
};

type ProductState = {
  name: string;
  categoryId: string;
  description: string | null;
};

function normalizeName(name: string) {
  return name.trim().toLowerCase();
}

function validateText(value: string, label: string, maximumLength: number) {
  const trimmedValue = value.trim();

  if (trimmedValue.length === 0) {
    throw new CatalogValidationError(`${label} is required.`);
  }

  if (trimmedValue.length > maximumLength) {
    throw new CatalogValidationError(`${label} is too long.`);
  }

  return trimmedValue;
}

function validateDescription(description: string) {
  const trimmedDescription = description.trim();
  return trimmedDescription.length > 0 ? validateText(trimmedDescription, "Description", 2_000) : null;
}

function mapCategory(row: CategoryRow): CatalogCategory {
  return { id: row.id, name: row.name };
}

function mapProduct(row: ProductRow): CatalogProduct {
  return {
    id: row.id,
    name: row.name,
    categoryId: row.category_id,
    categoryName: row.category_name,
    description: row.description
  };
}

function auditStatement(
  db: D1Database,
  actorUserId: string,
  action: string,
  entityType: string,
  entityId: string,
  oldState: unknown,
  newState: unknown
) {
  return db.prepare(
    `INSERT INTO audit_log
     (id, actor_user_id, action, entity_type, entity_id, old_state, new_state)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    crypto.randomUUID(),
    actorUserId,
    action,
    entityType,
    entityId,
    oldState === null ? null : JSON.stringify(oldState),
    newState === null ? null : JSON.stringify(newState)
  );
}

export async function getCatalog(db: D1Database) {
  const [categoryResult, productResult] = await Promise.all([
    db.prepare(
      `SELECT id, name
       FROM categories
       WHERE is_active = 1
       ORDER BY normalized_name`
    ).all<CategoryRow>(),
    db.prepare(
      `SELECT products.id, products.name, products.category_id,
              categories.name AS category_name, products.description
       FROM products
       JOIN categories ON categories.id = products.category_id
       WHERE products.is_active = 1
       ORDER BY products.name`
    ).all<ProductRow>()
  ]);

  return {
    categories: categoryResult.results.map(mapCategory),
    products: productResult.results.map(mapProduct)
  };
}

export async function createCategory(db: D1Database, actorUserId: string, name: string) {
  const categoryName = validateText(name, "Category name", 120);
  const normalizedName = normalizeName(categoryName);
  const existingCategory = await db.prepare(
    `SELECT id FROM categories WHERE normalized_name = ?`
  ).bind(normalizedName).first<{ id: string }>();

  if (existingCategory) {
    throw new CatalogValidationError("A category with that name already exists.");
  }

  const categoryId = crypto.randomUUID();
  await db.batch([
    db.prepare(
      `INSERT INTO categories (id, name, normalized_name)
       VALUES (?, ?, ?)`
    ).bind(categoryId, categoryName, normalizedName),
    auditStatement(db, actorUserId, "CATEGORY_CREATED", "CATEGORY", categoryId, null, {
      name: categoryName
    })
  ]);
}

export async function renameCategory(
  db: D1Database,
  actorUserId: string,
  categoryId: string,
  name: string
) {
  const categoryName = validateText(name, "Category name", 120);
  const normalizedName = normalizeName(categoryName);
  const existingCategory = await db.prepare(
    `SELECT id, name FROM categories WHERE id = ? AND is_active = 1`
  ).bind(categoryId).first<CategoryRow>();

  if (!existingCategory) {
    throw new CatalogValidationError("The category no longer exists.");
  }

  const duplicateCategory = await db.prepare(
    `SELECT id FROM categories WHERE normalized_name = ? AND id != ?`
  ).bind(normalizedName, categoryId).first<{ id: string }>();

  if (duplicateCategory) {
    throw new CatalogValidationError("A category with that name already exists.");
  }

  await db.batch([
    db.prepare(
      `UPDATE categories
       SET name = ?, normalized_name = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`
    ).bind(categoryName, normalizedName, categoryId),
    auditStatement(db, actorUserId, "CATEGORY_RENAMED", "CATEGORY", categoryId,
      { name: existingCategory.name }, { name: categoryName })
  ]);
}

async function loadActiveCategory(db: D1Database, categoryId: string) {
  const category = await db.prepare(
    `SELECT id, name FROM categories WHERE id = ? AND is_active = 1`
  ).bind(categoryId).first<CategoryRow>();

  if (!category) {
    throw new CatalogValidationError("Choose an active category.");
  }

  return category;
}

function validateProductInput(name: string, description: string) {
  return {
    name: validateText(name, "Product name", 160),
    description: validateDescription(description)
  } satisfies Pick<ProductState, "name" | "description">;
}

export async function createProduct(
  db: D1Database,
  actorUserId: string,
  name: string,
  categoryId: string,
  description: string
) {
  const productInput = validateProductInput(name, description);
  const category = await loadActiveCategory(db, categoryId);
  const productId = crypto.randomUUID();
  const productState: ProductState = {
    name: productInput.name,
    categoryId: category.id,
    description: productInput.description
  };

  await db.batch([
    db.prepare(
      `INSERT INTO products
       (id, name, category_id, description, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).bind(
      productId,
      productInput.name,
      category.id,
      productInput.description,
      actorUserId,
      actorUserId
    ),
    auditStatement(db, actorUserId, "PRODUCT_CREATED", "PRODUCT", productId, null, productState)
  ]);
}

export async function updateProduct(
  db: D1Database,
  actorUserId: string,
  productId: string,
  name: string,
  categoryId: string,
  description: string
) {
  const productInput = validateProductInput(name, description);
  const category = await loadActiveCategory(db, categoryId);
  const existingProduct = await db.prepare(
    `SELECT name, category_id, description
     FROM products WHERE id = ? AND is_active = 1`
  ).bind(productId).first<{
    name: string;
    category_id: string;
    description: string | null;
  }>();

  if (!existingProduct) {
    throw new CatalogValidationError("The product no longer exists.");
  }

  const oldState: ProductState = {
    name: existingProduct.name,
    categoryId: existingProduct.category_id,
    description: existingProduct.description
  };
  const newState: ProductState = {
    name: productInput.name,
    categoryId: category.id,
    description: productInput.description
  };

  await db.batch([
    db.prepare(
      `UPDATE products
       SET name = ?, category_id = ?, description = ?,
           updated_by = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`
    ).bind(
      productInput.name,
      category.id,
      productInput.description,
      actorUserId,
      productId
    ),
    auditStatement(db, actorUserId, "PRODUCT_UPDATED", "PRODUCT", productId, oldState, newState)
  ]);
}

export async function archiveProduct(db: D1Database, actorUserId: string, productId: string) {
  const existingProduct = await db.prepare(
    `SELECT name, category_id, description
     FROM products WHERE id = ? AND is_active = 1`
  ).bind(productId).first<{
    name: string;
    category_id: string;
    description: string | null;
  }>();

  if (!existingProduct) {
    throw new CatalogValidationError("The product is already archived or does not exist.");
  }

  const oldState: ProductState = {
    name: existingProduct.name,
    categoryId: existingProduct.category_id,
    description: existingProduct.description
  };

  await db.batch([
    db.prepare(
      `UPDATE products
       SET is_active = 0, archived_at = CURRENT_TIMESTAMP,
           updated_by = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`
    ).bind(actorUserId, productId),
    auditStatement(db, actorUserId, "PRODUCT_ARCHIVED", "PRODUCT", productId, oldState, null)
  ]);
}
