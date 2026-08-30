"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LOCALE_COOKIE_NAME, type Locale } from "@/lib/i18n";

function safeNextPath(value: string) {
  return value.startsWith("/") && !value.startsWith("//") ? value : "/";
}

export async function setLocaleAction(formData: FormData) {
  const localeValue = formData.get("locale");
  const nextValue = formData.get("next");
  const locale: Locale | null = localeValue === "en" || localeValue === "ar" ? localeValue : null;

  if (locale) {
    const cookieStore = await cookies();
    cookieStore.set({
      name: LOCALE_COOKIE_NAME,
      value: locale,
      path: "/",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 365,
      httpOnly: false
    });
  }

  redirect(safeNextPath(typeof nextValue === "string" ? nextValue : "/"));
}