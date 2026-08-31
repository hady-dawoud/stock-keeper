import Link from "next/link";
import LocaleToggle from "@/app/components/locale-toggle";
import { t } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale";

export default async function HomePage() {
  const locale = await getRequestLocale();

  return (
    <main className="relative min-h-screen overflow-hidden bg-slate-950">
      <div className="pointer-events-none absolute -start-24 -top-32 h-80 w-80 rounded-full bg-emerald-400/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -end-24 h-96 w-96 rounded-full bg-indigo-500/25 blur-3xl" />
      <div className="relative mx-auto flex min-h-screen max-w-6xl flex-col px-4 py-5 sm:px-8 sm:py-8">
        <header className="flex items-center justify-between gap-4">
          <Link className="flex min-w-0 items-center gap-3 text-white" href="/">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-white text-sm font-black text-slate-950 shadow-lg shadow-emerald-950/20">SK</span>
            <span className="truncate text-sm font-bold tracking-wide sm:text-base">{t(locale, "brand.name")}</span>
          </Link>
          <LocaleToggle locale={locale} nextPath="/" />
        </header>

        <section className="flex flex-1 flex-col justify-center py-14 sm:py-20">
          <p className="text-xs font-bold uppercase tracking-[0.24em] text-emerald-300 sm:text-sm">
            {t(locale, "home.kicker")}
          </p>
          <h1 className="mt-5 max-w-3xl text-4xl font-semibold tracking-tight text-white sm:text-6xl sm:leading-[1.05]">
            {t(locale, "home.title")}
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-slate-300 sm:text-lg sm:leading-8">
            {t(locale, "home.body")}
          </p>

          <div className="mt-10 grid gap-4 sm:grid-cols-2">
            <Link
              className="group relative overflow-hidden rounded-3xl border border-emerald-300/30 bg-gradient-to-br from-emerald-400 to-teal-700 p-5 text-white shadow-2xl shadow-emerald-950/30 transition duration-200 hover:-translate-y-1 hover:shadow-emerald-950/50 sm:p-6"
              href="/inventory"
            >
              <div className="absolute -end-8 -top-10 size-36 rounded-full bg-white/15 blur-2xl transition duration-200 group-hover:scale-125" />
              <div className="relative flex items-start justify-between gap-4">
                <span className="grid size-12 place-items-center rounded-2xl bg-white/20 text-2xl shadow-inner shadow-white/20" aria-hidden="true">↗</span>
                <span className="text-2xl transition duration-200 group-hover:translate-x-1" aria-hidden="true">→</span>
              </div>
              <h2 className="relative mt-10 text-2xl font-bold tracking-tight">{t(locale, "home.inventoryCardTitle")}</h2>
              <p className="relative mt-2 max-w-sm text-sm leading-6 text-emerald-50">{t(locale, "home.inventoryCardBody")}</p>
              <p className="relative mt-6 text-sm font-bold">{t(locale, "home.openInventory")}</p>
            </Link>

            <Link
              className="group relative overflow-hidden rounded-3xl border border-indigo-300/30 bg-gradient-to-br from-indigo-400 to-violet-700 p-5 text-white shadow-2xl shadow-indigo-950/30 transition duration-200 hover:-translate-y-1 hover:shadow-indigo-950/50 sm:p-6"
              href="/catalog"
            >
              <div className="absolute -end-8 -top-10 size-36 rounded-full bg-white/15 blur-2xl transition duration-200 group-hover:scale-125" />
              <div className="relative flex items-start justify-between gap-4">
                <span className="grid size-12 place-items-center rounded-2xl bg-white/20 text-2xl shadow-inner shadow-white/20" aria-hidden="true">▦</span>
                <span className="text-2xl transition duration-200 group-hover:translate-x-1" aria-hidden="true">→</span>
              </div>
              <h2 className="relative mt-10 text-2xl font-bold tracking-tight">{t(locale, "home.catalogCardTitle")}</h2>
              <p className="relative mt-2 max-w-sm text-sm leading-6 text-indigo-50">{t(locale, "home.catalogCardBody")}</p>
              <p className="relative mt-6 text-sm font-bold">{t(locale, "home.openCatalog")}</p>
            </Link>
          </div>

          <Link className="mt-8 w-fit text-sm font-semibold text-slate-300 underline decoration-slate-600 underline-offset-4 transition hover:text-white hover:decoration-white" href="/login">
            {t(locale, "nav.signIn")}
          </Link>
        </section>

        <p className="text-xs font-medium text-slate-500">{t(locale, "home.footerHint")}</p>
      </div>
    </main>
  );
}
