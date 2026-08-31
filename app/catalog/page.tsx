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
      <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-4 py-8 sm:px-6 sm:py-16">
        <div className="flex items-center justify-between gap-4">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500">{t(locale, "catalog.kicker")}</p>
          <LocaleToggle locale={locale} nextPath="/catalog" />
        </div>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">{t(locale, "catalog.signInTitle")}</h1>
        <p className="mt-4 text-base leading-7 text-slate-600 sm:text-lg sm:leading-8">{t(locale, "catalog.signInBody")}</p>
        <div className="mt-8 grid gap-3 sm:flex sm:flex-wrap">
          <Link className="rounded-xl bg-slate-950 px-4 py-3 text-center text-sm font-medium text-white" href="/login?next=/catalog">{t(locale, "nav.signIn")}</Link>
          <Link className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-center text-sm font-medium text-slate-700" href="/">{t(locale, "nav.returnHome")}</Link>
        </div>
      </main>
    );
  }

  const catalog = await getCatalog(db);
  const csrfToken = getCookie(authContext.request, CSRF_COOKIE_NAME) ?? "";
  const notice = queryMessage(messages.notice);
  const error = queryMessage(messages.error);

  return (
    <main className="mx-auto min-h-screen max-w-6xl px-4 py-5 sm:px-6 sm:py-12">
      <header className="relative border-b border-indigo-200 pb-5 before:absolute before:-top-5 before:start-0 before:h-1 before:w-24 before:rounded-full before:bg-indigo-500 sm:pb-8">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-700 sm:text-sm">{t(locale, "brand.name")}</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950 sm:mt-3 sm:text-4xl">{t(locale, "catalog.title")}</h1>
            <p className="mt-2 truncate text-sm text-slate-600">{t(locale, "auth.signedInAs", { name: user.displayName, role: roleLabel(locale, user.role) })}</p>
          </div>
          <div className="hidden items-center gap-4 sm:flex">
            <nav className="flex gap-4 text-sm font-medium text-slate-600">
              <Link className="underline-offset-4 hover:text-slate-950 hover:underline" href="/inventory">{t(locale, "nav.inventory")}</Link>
              <Link className="underline-offset-4 hover:text-slate-950 hover:underline" href="/">{t(locale, "nav.home")}</Link>
            </nav>
            <LocaleToggle locale={locale} nextPath="/catalog" />
            <AuthNav csrfToken={csrfToken} displayName={user.displayName} locale={locale} />
          </div>
        </div>
        <div className="mt-4 flex items-center justify-between gap-3 sm:hidden">
          <div className="flex items-center gap-2">
            <LocaleToggle locale={locale} nextPath="/catalog" />
            <Link className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700" href="/inventory">{t(locale, "nav.inventory")}</Link>
          </div>
          <AuthNav csrfToken={csrfToken} displayName={user.displayName} locale={locale} />
        </div>
        <nav aria-label={t(locale, "catalog.title")} className="mt-4 grid grid-cols-2 gap-2 sm:hidden">
          <a className="rounded-xl bg-indigo-600 px-3 py-3 text-center text-sm font-semibold text-white shadow-sm shadow-indigo-200" href="#add-product">{t(locale, "catalog.addProduct")}</a>
          <a className="rounded-xl border border-slate-300 bg-white px-3 py-3 text-center text-sm font-semibold text-slate-700" href="#products">{t(locale, "catalog.products")}</a>
        </nav>
      </header>

      {notice ? <p className="mt-5 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">{notice}</p> : null}
      {error ? <p className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p> : null}

      <section className="mt-6 grid gap-4 sm:gap-6 lg:grid-cols-2" id="add">
        <form action={createCategoryAction} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <input name="csrfToken" type="hidden" value={csrfToken} />
          <h2 className="text-lg font-semibold text-slate-950 sm:text-xl">{t(locale, "catalog.addCategory")}</h2>
          <label className="mt-5 block text-sm font-medium text-slate-700" htmlFor="category-name">{t(locale, "catalog.name")}</label>
          <input className="mt-2 min-h-12 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-base sm:text-sm" id="category-name" name="name" required maxLength={120} />
          <button className="mt-4 min-h-12 w-full rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-medium text-white sm:w-auto" type="submit">{t(locale, "catalog.addCategory")}</button>
        </form>

        <form action={createProductAction} className="rounded-2xl border border-indigo-200 bg-white p-4 shadow-sm shadow-indigo-100/70 sm:p-6" id="add-product">
          <input name="csrfToken" type="hidden" value={csrfToken} />
          <h2 className="text-lg font-semibold text-slate-950 sm:text-xl">{t(locale, "catalog.addProduct")}</h2>
          <label className="mt-5 block text-sm font-medium text-slate-700">{t(locale, "catalog.name")}<input className="mt-2 min-h-12 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-base sm:text-sm" name="name" required maxLength={160} /></label>
          <label className="mt-4 block text-sm font-medium text-slate-700">{t(locale, "catalog.category")}<select className="mt-2 min-h-12 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-base sm:text-sm" name="categoryId" required defaultValue=""><option disabled value="">{t(locale, "catalog.chooseCategory")}</option>{catalog.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
          <label className="mt-4 block text-sm font-medium text-slate-700">{t(locale, "catalog.description")}<textarea className="mt-2 min-h-24 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-base sm:text-sm" name="description" maxLength={2_000} /></label>
          <button className="mt-4 min-h-12 w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300 sm:w-auto" disabled={catalog.categories.length === 0} type="submit">{t(locale, "catalog.addProduct")}</button>
        </form>
      </section>

      <section className="mt-6 grid gap-4 sm:mt-10 sm:gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6" id="categories">
          <h2 className="text-xl font-semibold text-slate-950">{t(locale, "catalog.categories")}</h2>
          <div className="mt-5 space-y-4">
            {catalog.categories.length === 0 ? <p className="text-sm text-slate-500">{t(locale, "catalog.noCategories")}</p> : catalog.categories.map((category) => (
              <form action={renameCategoryAction} className="flex items-center gap-2" key={category.id}>
                <input name="csrfToken" type="hidden" value={csrfToken} />
                <input name="categoryId" type="hidden" value={category.id} />
                <input className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm" defaultValue={category.name} name="name" required maxLength={120} />
                <button className="min-h-11 shrink-0 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50" type="submit">{t(locale, "catalog.save")}</button>
              </form>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6" id="products">
          <h2 className="text-xl font-semibold text-slate-950">{t(locale, "catalog.products")}</h2>
          <div className="mt-5 space-y-6">
            {catalog.products.length === 0 ? <p className="text-sm text-slate-500">{t(locale, "catalog.noProducts")}</p> : catalog.products.map((product) => (
              <details className="border-b border-slate-100 pb-4 last:border-0 last:pb-0" key={product.id}>
                <summary className="cursor-pointer rounded-lg py-2 text-base font-semibold text-slate-900 underline-offset-4 hover:underline">
                  <span>{product.name}</span>
                  <span className="ms-2 text-sm font-normal text-slate-500">{product.categoryName}</span>
                </summary>
                <form action={updateProductAction} className="mt-3 space-y-3">
                  <input name="csrfToken" type="hidden" value={csrfToken} />
                  <input name="productId" type="hidden" value={product.id} />
                  <input className="min-h-12 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm" defaultValue={product.name} name="name" required maxLength={160} aria-label={`${product.name} ${t(locale, "catalog.name")}`} />
                  <select className="min-h-12 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm" defaultValue={product.categoryId} name="categoryId" aria-label={`${product.name} ${t(locale, "catalog.category")}`}>{catalog.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
                  <textarea className="min-h-20 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm" defaultValue={product.description ?? ""} name="description" maxLength={2_000} aria-label={`${product.name} ${t(locale, "catalog.description")}`} />
                  <button className="min-h-11 rounded-xl bg-slate-950 px-3 py-2 text-sm font-medium text-white" type="submit">{t(locale, "catalog.saveProduct")}</button>
                </form>
                <form action={archiveProductAction} className="mt-2">
                  <input name="csrfToken" type="hidden" value={csrfToken} />
                  <input name="productId" type="hidden" value={product.id} />
                  <button className="min-h-11 text-sm font-medium text-red-700 underline-offset-4 hover:underline" type="submit">{t(locale, "catalog.archiveProduct")}</button>
                </form>
              </details>
            ))}
          </div>
        </section>
      </section>
    </main>
  );
}
