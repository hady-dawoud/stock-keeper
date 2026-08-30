import Link from "next/link";
import { t } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale";

export default async function NotFound() {
  const locale = await getRequestLocale();

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6 py-16">
      <p className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500">
        {t(locale, "errors.notFoundKicker")}
      </p>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight text-slate-950">
        {t(locale, "errors.notFoundTitle")}
      </h1>
      <Link
        className="mt-8 w-fit rounded-lg bg-slate-950 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-700"
        href="/"
      >
        {t(locale, "nav.returnHome")}
      </Link>
    </main>
  );
}