import { cookies } from "next/headers";
import {
  getLocaleFromCookieValue,
  LOCALE_COOKIE_NAME,
  type Locale
} from "@/lib/i18n";

export async function getRequestLocale(): Promise<Locale> {
  const cookieStore = await cookies();
  return getLocaleFromCookieValue(cookieStore.get(LOCALE_COOKIE_NAME)?.value);
}

export function isRtl(locale: Locale) {
  return locale === "ar";
}