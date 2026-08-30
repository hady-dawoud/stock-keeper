"use client";

import { useEffect, useState } from "react";
import { getLocaleFromCookieValue, LOCALE_COOKIE_NAME, t, type Locale } from "@/lib/i18n";

function readLocaleCookie(): Locale {
  if (typeof document === "undefined") {
    return "en";
  }

  const cookie = document.cookie
    .split(";")
    .map((segment) => segment.trim())
    .find((segment) => segment.startsWith(`${LOCALE_COOKIE_NAME}=`));
  const value = cookie ? decodeURIComponent(cookie.slice(LOCALE_COOKIE_NAME.length + 1)) : null;
  return getLocaleFromCookieValue(value);
}

export default function ErrorPage({
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [locale, setLocale] = useState<Locale>("en");

  useEffect(() => {
    setLocale(readLocaleCookie());
  }, []);

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6 py-16">
      <p className="text-sm font-semibold uppercase tracking-[0.2em] text-red-600">
        {t(locale, "errors.somethingWentWrong")}
      </p>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight text-slate-950">
        {t(locale, "errors.pageCouldNotLoad")}
      </h1>
      <button
        className="mt-8 w-fit rounded-lg bg-slate-950 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-700"
        onClick={reset}
        type="button"
      >
        {t(locale, "errors.tryAgain")}
      </button>
    </main>
  );
}