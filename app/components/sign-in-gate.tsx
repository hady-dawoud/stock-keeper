import Link from "next/link";
import LocaleToggle from "@/app/components/locale-toggle";
import { t, type Locale } from "@/lib/i18n";

type SignInGateProps = {
  locale: Locale;
  nextPath: string;
  title: string;
  body: string;
  signInHref: string;
};

export default function SignInGate({ locale, nextPath, title, body, signInHref }: SignInGateProps) {
  return (
    <main className="gate-page">
      <header className="bar">
        <Link className="brand" href="/">
          <span className="mark">SK</span>
          {t(locale, "brand.name")}
        </Link>
        <LocaleToggle locale={locale} nextPath={nextPath} />
      </header>
      <section className="gate-copy">
        <h1>{title}</h1>
        <p>{body}</p>
        <div className="actions">
          <Link className="btn btn-green" href={signInHref}>{t(locale, "nav.signIn")}</Link>
          <Link className="btn btn-line" href="/">{t(locale, "nav.returnHome")}</Link>
        </div>
      </section>
    </main>
  );
}
