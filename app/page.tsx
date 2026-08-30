import Link from "next/link";
import LocaleToggle from "@/app/components/locale-toggle";
import { t } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale";

export default async function HomePage() {
  const locale = await getRequestLocale();

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6 py-16">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500">
          {t(locale, "home.kicker")}
        </p>
        <LocaleToggle locale={locale} nextPath="/" />
      </div>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight text-slate-950">
        {t(locale, "home.title")}
      </h1>
      <p className="mt-4 max-w-xl text-lg leading-8 text-slate-600">
        {t(locale, "home.body")}
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link
          className="rounded-lg bg-slate-950 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-700"
          href="/catalog"
        >
          {t(locale, "home.openCatalog")}
        </Link>
        <Link
          className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-white"
          href="/inventory"
        >
          {t(locale, "home.openInventory")}
        </Link>
        <Link
          className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-white"
          href="/login"
        >
          {t(locale, "nav.signIn")}
        </Link>
      </div>
    </main>
  );
}