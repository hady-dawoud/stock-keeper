import { setLocaleAction } from "@/app/locale/actions";
import type { Locale } from "@/lib/i18n";

type LocaleToggleProps = {
  locale: Locale;
  nextPath: string;
};

function localeButtonClass(active: boolean) {
  return active
    ? "min-h-10 rounded-md bg-slate-950 px-3 py-1.5 text-xs font-semibold text-white"
    : "min-h-10 rounded-md px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-950";
}

export default function LocaleToggle({ locale, nextPath }: LocaleToggleProps) {
  return (
    <form action={setLocaleAction} className="flex items-center rounded-lg border border-slate-300 bg-white p-1">
      <input name="next" type="hidden" value={nextPath} />
      <button className={localeButtonClass(locale === "en")} name="locale" type="submit" value="en">
        EN
      </button>
      <button className={localeButtonClass(locale === "ar")} name="locale" type="submit" value="ar">
        عربي
      </button>
    </form>
  );
}
