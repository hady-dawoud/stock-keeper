"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireServerActionAuth } from "@/lib/auth/server";
import { t, translateKnownError } from "@/lib/i18n";
import {
  createInventoryCorrection,
  createInventoryTransaction,
  InventoryValidationError
} from "@/lib/inventory/service";
import { getRequestLocale } from "@/lib/locale";

function formText(formData: FormData, fieldName: string) {
  const fieldValue = formData.get(fieldName);
  return typeof fieldValue === "string" ? fieldValue : "";
}

function redirectWithError(message: string): never {
  redirect(`/inventory?error=${encodeURIComponent(message)}`);
}

export async function createInventoryTransactionAction(formData: FormData) {
  const locale = await getRequestLocale();
  const { db, user } = await requireServerActionAuth(formData, "/inventory");

  try {
    await createInventoryTransaction(db, user.id, {
      productId: formText(formData, "productId"),
      transactionType: formText(formData, "transactionType"),
      quantity: formText(formData, "quantity"),
      adjustmentDirection: formText(formData, "adjustmentDirection"),
      location: formText(formData, "location"),
      expiresAt: formText(formData, "expiresAt"),
      occurredAt: formText(formData, "occurredAt"),
      note: formText(formData, "note"),
      idempotencyKey: formText(formData, "idempotencyKey")
    });
  } catch (error) {
    if (error instanceof InventoryValidationError) {
      redirectWithError(translateKnownError(locale, error.message));
    }

    throw error;
  }

  revalidatePath("/inventory");
  redirect(`/inventory?notice=${encodeURIComponent(t(locale, "inventory.notice.movementRecorded"))}`);
}

export async function createInventoryCorrectionAction(formData: FormData) {
  const locale = await getRequestLocale();
  const { db, user } = await requireServerActionAuth(formData, "/inventory");

  try {
    await createInventoryCorrection(db, user.id, {
      transactionId: formText(formData, "transactionId"),
      quantity: formText(formData, "quantity"),
      note: formText(formData, "note"),
      reason: formText(formData, "reason"),
      idempotencyKey: formText(formData, "idempotencyKey")
    });
  } catch (error) {
    if (error instanceof InventoryValidationError) {
      redirectWithError(translateKnownError(locale, error.message));
    }

    throw error;
  }

  revalidatePath("/inventory");
  redirect(`/inventory?notice=${encodeURIComponent(t(locale, "inventory.notice.correctionSaved"))}`);
}
