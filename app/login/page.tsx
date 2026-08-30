import Link from "next/link";
import LoginForm from "@/app/login/login-form";
import LocaleToggle from "@/app/components/locale-toggle";
import { t } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale";

type LoginPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function queryMessage(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function safeNextPath(value: string) {
  return value.startsWith("/") && !value.startsWith("//") ? value : "/";
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const locale = await getRequestLocale();
  const params = await searchParams;
  const nextPath = safeNextPath(queryMessage(params.next) ?? "/");

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-4 py-8 sm:px-6 sm:py-16">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500">
          {t(locale, "login.kicker")}
        </p>
        <LocaleToggle locale={locale} nextPath="/login" />
      </div>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
        {t(locale, "login.title")}
      </h1>
      <p className="mt-4 max-w-xl text-base leading-7 text-slate-600 sm:text-lg sm:leading-8">
        {t(locale, "login.body")}
      </p>
      <LoginForm locale={locale} nextPath={nextPath} />
      <Link
        className="mt-8 w-fit text-sm font-medium text-slate-600 underline-offset-4 hover:text-slate-950 hover:underline"
        href="/"
      >
        {t(locale, "nav.returnHome")}
      </Link>
    </main>
  );
}
