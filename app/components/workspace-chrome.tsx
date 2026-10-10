import Link from "next/link";
import AuthNav from "@/app/components/auth-nav";
import LocaleToggle from "@/app/components/locale-toggle";
import { t, type Locale } from "@/lib/i18n";

type WorkspaceSection = "stock" | "catalog";

type WorkspaceChromeProps = {
  locale: Locale;
  nextPath: string;
  current: WorkspaceSection;
  csrfToken: string;
  displayName: string;
};

const sections: { id: WorkspaceSection; href: string; label: "nav.inventory" | "nav.catalog" }[] = [
  { id: "stock", href: "/inventory", label: "nav.inventory" },
  { id: "catalog", href: "/catalog", label: "nav.catalog" }
];

export default function WorkspaceChrome({ locale, nextPath, current, csrfToken, displayName }: WorkspaceChromeProps) {
  return (
    <>
      <header className="bar">
        <Link className="brand" href="/">
          <span className="mark">SK</span>
          {t(locale, "brand.name")}
        </Link>
        <div className="tools">
          <nav className="nav" aria-label={t(locale, "nav.workspace")}>
            {sections.map((section) => (
              <Link aria-current={section.id === current ? "page" : undefined} href={section.href} key={section.id}>
                {t(locale, section.label)}
              </Link>
            ))}
          </nav>
          <LocaleToggle locale={locale} nextPath={nextPath} />
          <AuthNav csrfToken={csrfToken} displayName={displayName} locale={locale} />
        </div>
      </header>
      <nav className="dock" aria-label={t(locale, "nav.workspace")}>
        {sections.map((section) => (
          <Link aria-current={section.id === current ? "page" : undefined} href={section.href} key={section.id}>
            {t(locale, section.label)}
          </Link>
        ))}
      </nav>
    </>
  );
}
