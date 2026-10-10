import Link from "next/link";
import LocaleToggle from "@/app/components/locale-toggle";
import { t } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale";

export default async function HomePage() {
  const locale = await getRequestLocale();

  return (
    <main className="pitch pitch-home">
      <div className="pitch-top">
        <p className="pitch-mark">{t(locale, "brand.name")}</p>
        <LocaleToggle locale={locale} nextPath="/" />
      </div>
      <div>
        <h1>{t(locale, "home.title")}</h1>
        <p>{t(locale, "home.body")}</p>
        <div className="actions">
          <Link className="btn btn-green" href="/login">{t(locale, "nav.signIn")}</Link>
          <Link className="btn btn-line btn-on-slate" href="/inventory">{t(locale, "nav.inventory")}</Link>
          <Link className="btn btn-line btn-on-slate" href="/catalog">{t(locale, "nav.catalog")}</Link>
        </div>
      </div>
    </main>
  );
}
