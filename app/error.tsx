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
    <main className="missing">
      <p className="down">{t(locale, "errors.somethingWentWrong")}</p>
      <h1>{t(locale, "errors.pageCouldNotLoad")}</h1>
      <div className="actions">
        <button className="btn btn-green" onClick={reset} type="button">
          {t(locale, "errors.tryAgain")}
        </button>
      </div>
    </main>
  );
}
