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
    <main className="entry">
      <section className="pitch">
        <p className="pitch-mark">{t(locale, "brand.name")}</p>
        <div>
          <h1>{t(locale, "home.title")}</h1>
          <p>{t(locale, "home.body")}</p>
        </div>
      </section>
      <section className="gate">
        <div className="tools">
          <LocaleToggle locale={locale} nextPath="/login" />
        </div>
        <h1>{t(locale, "login.kicker")}</h1>
        <LoginForm locale={locale} nextPath={nextPath} />
        <Link className="text-link" href="/">{t(locale, "nav.returnHome")}</Link>
      </section>
    </main>
  );
}
