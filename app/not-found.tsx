import Link from "next/link";
import { t } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale";

export default async function NotFound() {
  const locale = await getRequestLocale();

  return (
    <main className="missing">
      <p className="muted">{t(locale, "errors.notFoundKicker")}</p>
      <h1>{t(locale, "errors.notFoundTitle")}</h1>
      <div className="actions">
        <Link className="btn btn-green" href="/">{t(locale, "nav.returnHome")}</Link>
      </div>
    </main>
  );
}
