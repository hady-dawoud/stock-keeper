import Link from "next/link";
import AuthNav from "@/app/components/auth-nav";
import LocaleToggle from "@/app/components/locale-toggle";
import {
  archiveProductAction,
  createCategoryAction,
  createProductAction,
  renameCategoryAction,
  updateProductAction
} from "@/app/catalog/actions";
import { CSRF_COOKIE_NAME, getCookie } from "@/lib/auth/cookies";
import { getServerAuthContext } from "@/lib/auth/server";
import { getCatalog } from "@/lib/catalog/service";
import { t, type Locale } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale";

type CatalogPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function queryMessage(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function roleLabel(locale: Locale, role: string) {
  return role === "PROVIDER" || role === "SELLER" ? t(locale, `role.${role}`) : role;
}

export default async function CatalogPage({ searchParams }: CatalogPageProps) {
  const locale = await getRequestLocale();
  const authContext = await getServerAuthContext("/catalog");
  const { user, db } = authContext;
  const messages = await searchParams;

  if (!user) {
    return (
      <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6 py-16">
        <div className="flex items-center justify-between gap-4">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500">{t(locale, "catalog.kicker")}</p>
          <LocaleToggle locale={locale} nextPath="/catalog" />
        </div>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight text-slate-950">{t(locale, "catalog.signInTitle")}</h1>
        <p className="mt-4 text-lg leading-8 text-slate-600">{t(locale, "catalog.signInBody")}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link className="rounded-lg bg-slate-950 px-4 py-2.5 text-sm font-medium text-white" href="/login?next=/catalog">{t(locale, "nav.signIn")}</Link>
          <Link className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700" href="/">{t(locale, "nav.returnHome")}</Link>
        </div>
      </main>
    );
  }

  const catalog = await getCatalog(db);
  const csrfToken = getCookie(authContext.request, CSRF_COOKIE_NAME) ?? "";
  const notice = queryMessage(messages.notice);
  const error = queryMessage(messages.error);

  return (
    <main className="mx-auto min-h-screen max-w-6xl px-6 py-12">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-8">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-700">{t(locale, "brand.name")}</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight text-slate-950">{t(locale, "catalog.title")}</h1>
          <p className="mt-2 text-slate-600">{t(locale, "auth.signedInAs", { name: user.displayName, role: roleLabel(locale, user.role) })}</p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <nav className="flex gap-4 text-sm font-medium text-slate-600">
            <Link className="underline-offset-4 hover:text-slate-950 hover:underline" href="/inventory">{t(locale, "nav.inventory")}</Link>
            <Link className="underline-offset-4 hover:text-slate-950 hover:underline" href="/">{t(locale, "nav.home")}</Link>
          </nav>
          <LocaleToggle locale={locale} nextPath="/catalog" />
          <AuthNav csrfToken={csrfToken} displayName={user.displayName} locale={locale} />
        </div>
      </header>

      {notice ? <p className="mt-6 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</p> : null}
      {error ? <p className="mt-6 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p> : null}

      <section className="mt-8 grid gap-6 lg:grid-cols-2">
        <form action={createCategoryAction} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <input name="csrfToken" type="hidden" value={csrfToken} />
          <h2 className="text-xl font-semibold text-slate-950">{t(locale, "catalog.addCategory")}</h2>
          <label className="mt-5 block text-sm font-medium text-slate-700" htmlFor="category-name">{t(locale, "catalog.name")}</label>
          <input className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5" id="category-name" name="name" required maxLength={120} />
          <button className="mt-4 rounded-lg bg-slate-950 px-4 py-2.5 text-sm font-medium text-white" type="submit">{t(locale, "catalog.addCategory")}</button>
        </form>

        <form action={createProductAction} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <input name="csrfToken" type="hidden" value={csrfToken} />
          <h2 className="text-xl font-semibold text-slate-950">{t(locale, "catalog.addProduct")}</h2>
          <label className="mt-5 block text-sm font-medium text-slate-700">{t(locale, "catalog.name")}<input className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5" name="name" required maxLength={160} /></label>
          <label className="mt-4 block text-sm font-medium text-slate-700">{t(locale, "catalog.category")}<select className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5" name="categoryId" required defaultValue=""><option disabled value="">{t(locale, "catalog.chooseCategory")}</option>{catalog.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
          <label className="mt-4 block text-sm font-medium text-slate-700">{t(locale, "catalog.description")}<textarea className="mt-2 min-h-24 w-full rounded-lg border border-slate-300 px-3 py-2.5" name="description" maxLength={2_000} /></label>
          <button className="mt-4 rounded-lg bg-slate-950 px-4 py-2.5 text-sm font-medium text-white disabled:cursor-not-allowed disabled:bg-slate-300" disabled={catalog.categories.length === 0} type="submit">{t(locale, "catalog.addProduct")}</button>
        </form>
      </section>

      <section className="mt-10 grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-semibold text-slate-950">{t(locale, "catalog.categories")}</h2>
          <div className="mt-5 space-y-4">
            {catalog.categories.length === 0 ? <p className="text-sm text-slate-500">{t(locale, "catalog.noCategories")}</p> : catalog.categories.map((category) => (
              <form action={renameCategoryAction} className="flex gap-2" key={category.id}>
                <input name="csrfToken" type="hidden" value={csrfToken} />
                <input name="categoryId" type="hidden" value={category.id} />
                <input className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2" defaultValue={category.name} name="name" required maxLength={120} />
                <button className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50" type="submit">{t(locale, "catalog.save")}</button>
              </form>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-semibold text-slate-950">{t(locale, "catalog.products")}</h2>
          <div className="mt-5 space-y-6">
            {catalog.products.length === 0 ? <p className="text-sm text-slate-500">{t(locale, "catalog.noProducts")}</p> : catalog.products.map((product) => (
              <div className="border-b border-slate-100 pb-6 last:border-0 last:pb-0" key={product.id}>
                <form action={updateProductAction} className="space-y-3">
                  <input name="csrfToken" type="hidden" value={csrfToken} />
                  <input name="productId" type="hidden" value={product.id} />
                  <input className="w-full rounded-lg border border-slate-300 px-3 py-2" defaultValue={product.name} name="name" required maxLength={160} aria-label={`${product.name} ${t(locale, "catalog.name")}`} />
                  <select className="w-full rounded-lg border border-slate-300 px-3 py-2" defaultValue={product.categoryId} name="categoryId" aria-label={`${product.name} ${t(locale, "catalog.category")}`}>{catalog.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
                  <textarea className="min-h-20 w-full rounded-lg border border-slate-300 px-3 py-2" defaultValue={product.description ?? ""} name="description" maxLength={2_000} aria-label={`${product.name} ${t(locale, "catalog.description")}`} />
                  <button className="rounded-lg bg-slate-950 px-3 py-2 text-sm font-medium text-white" type="submit">{t(locale, "catalog.saveProduct")}</button>
                </form>
                <form action={archiveProductAction} className="mt-2">
                  <input name="csrfToken" type="hidden" value={csrfToken} />
                  <input name="productId" type="hidden" value={product.id} />
                  <button className="text-sm font-medium text-red-700 underline-offset-4 hover:underline" type="submit">{t(locale, "catalog.archiveProduct")}</button>
                </form>
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
