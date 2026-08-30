import Link from "next/link";
import LocaleToggle from "@/app/components/locale-toggle";
import { t } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale";

export default async function HomePage() {
  const locale = await getRequestLocale();

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-4 py-8 sm:px-6 sm:py-16">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500">
          {t(locale, "home.kicker")}
        </p>
        <LocaleToggle locale={locale} nextPath="/" />
      </div>
      <h1 className="mt-4 max-w-xl text-4xl font-semibold tracking-tight text-slate-950 sm:text-5xl">
        {t(locale, "home.title")}
      </h1>
      <p className="mt-4 max-w-xl text-base leading-7 text-slate-600 sm:text-lg sm:leading-8">
        {t(locale, "home.body")}
      </p>
      <div className="mt-8 grid gap-3 sm:flex sm:flex-wrap">
        <Link
          className="rounded-xl bg-emerald-600 px-5 py-3 text-center text-sm font-semibold text-white transition hover:bg-emerald-700"
          href="/inventory"
        >
          {t(locale, "home.openInventory")}
        </Link>
        <Link
          className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-center text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          href="/catalog"
        >
          {t(locale, "home.openCatalog")}
        </Link>
        <Link
          className="rounded-xl border border-transparent px-5 py-3 text-center text-sm font-medium text-slate-600 transition hover:border-slate-200 hover:bg-white"
          href="/login"
        >
          {t(locale, "nav.signIn")}
        </Link>
      </div>
    </main>
  );
}
