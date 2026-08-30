"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireServerActionAuth } from "@/lib/auth/server";
import {
  archiveProduct,
  CatalogValidationError,
  createCategory,
  createProduct,
  renameCategory,
  updateProduct
} from "@/lib/catalog/service";
import { t, translateKnownError } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale";

function formText(formData: FormData, fieldName: string) {
  const fieldValue = formData.get(fieldName);
  return typeof fieldValue === "string" ? fieldValue : "";
}

function redirectWithError(message: string): never {
  redirect(`/catalog?error=${encodeURIComponent(message)}`);
}

async function runCatalogMutation(
  formData: FormData,
  mutation: (db: D1Database, actorUserId: string) => Promise<void>,
  successKey: string
) {
  const locale = await getRequestLocale();
  const { db, user } = await requireServerActionAuth(formData);

  try {
    await mutation(db, user.id);
  } catch (error) {
    if (error instanceof CatalogValidationError) {
      redirectWithError(translateKnownError(locale, error.message));
    }

    throw error;
  }

  revalidatePath("/catalog");
  redirect(`/catalog?notice=${encodeURIComponent(t(locale, successKey))}`);
}

export async function createCategoryAction(formData: FormData) {
  await runCatalogMutation(
    formData,
    (db, actorUserId) => createCategory(db, actorUserId, formText(formData, "name")),
    "catalog.notice.categoryAdded"
  );
}

export async function renameCategoryAction(formData: FormData) {
  await runCatalogMutation(
    formData,
    (db, actorUserId) => renameCategory(
      db,
      actorUserId,
      formText(formData, "categoryId"),
      formText(formData, "name")
    ),
    "catalog.notice.categoryUpdated"
  );
}

export async function createProductAction(formData: FormData) {
  await runCatalogMutation(
    formData,
    (db, actorUserId) => createProduct(
      db,
      actorUserId,
      formText(formData, "name"),
      formText(formData, "categoryId"),
      formText(formData, "description")
    ),
    "catalog.notice.productAdded"
  );
}

export async function updateProductAction(formData: FormData) {
  await runCatalogMutation(
    formData,
    (db, actorUserId) => updateProduct(
      db,
      actorUserId,
      formText(formData, "productId"),
      formText(formData, "name"),
      formText(formData, "categoryId"),
      formText(formData, "description")
    ),
    "catalog.notice.productUpdated"
  );
}

export async function archiveProductAction(formData: FormData) {
  await runCatalogMutation(
    formData,
    (db, actorUserId) => archiveProduct(db, actorUserId, formText(formData, "productId")),
    "catalog.notice.productArchived"
  );
}
