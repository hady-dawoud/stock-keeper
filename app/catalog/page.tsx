import SignInGate from "@/app/components/sign-in-gate";
import WorkspaceChrome from "@/app/components/workspace-chrome";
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
      <SignInGate
        body={t(locale, "catalog.signInBody")}
        locale={locale}
        nextPath="/catalog"
        signInHref="/login?next=/catalog"
        title={t(locale, "catalog.signInTitle")}
      />
    );
  }

  const catalog = await getCatalog(db);
  const csrfToken = getCookie(authContext.request, CSRF_COOKIE_NAME) ?? "";
  const notice = queryMessage(messages.notice);
  const error = queryMessage(messages.error);

  return (
    <main className="workspace">
      <WorkspaceChrome
        csrfToken={csrfToken}
        current="catalog"
        displayName={user.displayName}
        locale={locale}
        nextPath="/catalog"
      />
      <p className="who">{t(locale, "auth.signedInAs", { name: user.displayName, role: roleLabel(locale, user.role) })}</p>
      {notice ? <p className="banner notice" role="status">{notice}</p> : null}
      {error ? <p className="banner alert" role="alert">{error}</p> : null}

      <div className="cols">
        <section className="col" id="categories">
          <h2>{t(locale, "catalog.categories")}</h2>
          <form action={createCategoryAction} className="inline">
            <input name="csrfToken" type="hidden" value={csrfToken} />
            <label htmlFor="category-name">
              {t(locale, "catalog.name")}
              <input id="category-name" name="name" required maxLength={120} />
            </label>
            <button className="btn btn-line" type="submit">{t(locale, "catalog.add")}</button>
          </form>
          <div className="list">
            {catalog.categories.length === 0 ? <p className="empty">{t(locale, "catalog.noCategories")}</p> : catalog.categories.map((category) => (
              <form action={renameCategoryAction} className="list-row" key={category.id}>
                <input name="csrfToken" type="hidden" value={csrfToken} />
                <input name="categoryId" type="hidden" value={category.id} />
                <input aria-label={category.name} defaultValue={category.name} name="name" required maxLength={120} />
                <button className="btn btn-line" type="submit">{t(locale, "catalog.save")}</button>
              </form>
            ))}
          </div>
        </section>

        <section className="col" id="products">
          <h2>{t(locale, "catalog.products")}</h2>
          <form action={createProductAction} className="stack" id="add-product">
            <input name="csrfToken" type="hidden" value={csrfToken} />
            <label>
              {t(locale, "catalog.name")}
              <input name="name" required maxLength={160} />
            </label>
            <label>
              {t(locale, "catalog.category")}
              <select name="categoryId" required defaultValue="">
                <option disabled value="">{t(locale, "catalog.chooseCategory")}</option>
                {catalog.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </label>
            <label>
              {t(locale, "catalog.description")}
              <textarea name="description" maxLength={2_000} />
            </label>
            <button className="btn btn-green" disabled={catalog.categories.length === 0} type="submit">{t(locale, "catalog.addProduct")}</button>
          </form>
          <div className="list">
            {catalog.products.length === 0 ? <p className="empty">{t(locale, "catalog.noProducts")}</p> : catalog.products.map((product) => (
              <details key={product.id}>
                <summary>
                  <span>{product.name}</span>
                  <span className="muted">{product.categoryName}</span>
                </summary>
                <form action={updateProductAction} className="stack">
                  <input name="csrfToken" type="hidden" value={csrfToken} />
                  <input name="productId" type="hidden" value={product.id} />
                  <input aria-label={`${product.name} ${t(locale, "catalog.name")}`} defaultValue={product.name} name="name" required maxLength={160} />
                  <select aria-label={`${product.name} ${t(locale, "catalog.category")}`} defaultValue={product.categoryId} name="categoryId">
                    {catalog.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                  </select>
                  <textarea aria-label={`${product.name} ${t(locale, "catalog.description")}`} defaultValue={product.description ?? ""} name="description" maxLength={2_000} />
                  <button className="btn btn-line" type="submit">{t(locale, "catalog.saveProduct")}</button>
                </form>
                <form action={archiveProductAction}>
                  <input name="csrfToken" type="hidden" value={csrfToken} />
                  <input name="productId" type="hidden" value={product.id} />
                  <button className="btn btn-text" type="submit">{t(locale, "catalog.archiveProduct")}</button>
                </form>
              </details>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
