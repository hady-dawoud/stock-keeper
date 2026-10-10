import { setLocaleAction } from "@/app/locale/actions";
import type { Locale } from "@/lib/i18n";

type LocaleToggleProps = {
  locale: Locale;
  nextPath: string;
};

export default function LocaleToggle({ locale, nextPath }: LocaleToggleProps) {
  return (
    <form action={setLocaleAction} className="locale">
      <input name="next" type="hidden" value={nextPath} />
      <button aria-pressed={locale === "en"} name="locale" type="submit" value="en">
        EN
      </button>
      <button aria-pressed={locale === "ar"} lang="ar" name="locale" type="submit" value="ar">
        عربي
      </button>
    </form>
  );
}
