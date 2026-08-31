import Link from "next/link";
import AuthNav from "@/app/components/auth-nav";
import LocaleToggle from "@/app/components/locale-toggle";
import { CSRF_COOKIE_NAME, getCookie } from "@/lib/auth/cookies";
import { getServerAuthContext } from "@/lib/auth/server";
import {
  createInventoryCorrectionAction,
  createInventoryTransactionAction
} from "@/app/inventory/actions";
import { t, numberLocale, type Locale } from "@/lib/i18n";
import {
  getInventory,
  INVENTORY_LOCATIONS,
  INVENTORY_TRANSACTION_TYPES,
  type InventoryProduct,
  type InventoryTransaction
} from "@/lib/inventory/service";
import { getRequestLocale } from "@/lib/locale";
import { APP_TIME_ZONE, formatAppDateOnly, getAppDateTimeLocalValue } from "@/lib/timezone";

type InventoryPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

type CorrectionDetailsProps = {
  csrfToken: string;
  locale: Locale;
  transaction: InventoryTransaction;
};

function queryMessage(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function formatQuantity(quantity: number, locale: Locale) {
  return quantity.toLocaleString(numberLocale(locale));
}

function formatWhen(value: string, locale: Locale) {
  return new Intl.DateTimeFormat(numberLocale(locale), {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: APP_TIME_ZONE
  }).format(new Date(value));
}

function roleLabel(locale: Locale, role: string) {
  return role === "PROVIDER" || role === "SELLER" ? t(locale, `role.${role}`) : role;
}

function correctionSummary(quantity: number, note: string | null, locale: Locale) {
  return `${formatQuantity(quantity, locale)}${note ? ` · ${note}` : ""}`;
}

function StockCards({ products, locale }: { products: InventoryProduct[]; locale: Locale }) {
  if (products.length === 0) {
    return <p className="text-sm text-slate-500">{t(locale, "inventory.noActiveProducts")}</p>;
  }

  return (
    <div className="grid gap-3 sm:hidden">
      {products.map((product) => (
        <article className="rounded-xl bg-slate-50 p-4" key={product.id}>
          <div className="flex items-start justify-between gap-3">
            <h3 className="min-w-0 text-base font-semibold text-slate-950">{product.name}</h3>
            <div className="shrink-0 rounded-lg bg-emerald-100 px-2.5 py-1 text-end">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-800">{t(locale, "inventory.total")}</p>
              <p className="text-lg font-bold text-emerald-900">{formatQuantity(product.quantityOnHand, locale)}</p>
            </div>
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-slate-500">{t(locale, "inventory.warehouse")}</dt>
              <dd className="mt-0.5 font-semibold text-slate-900">{formatQuantity(product.quantityInStock, locale)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">{t(locale, "inventory.market")}</dt>
              <dd className="mt-0.5 font-semibold text-slate-900">{formatQuantity(product.quantityInMarket, locale)}</dd>
            </div>
          </dl>
        </article>
      ))}
    </div>
  );
}

function StockTable({ products, locale }: { products: InventoryProduct[]; locale: Locale }) {
  return (
    <div className="mt-5 hidden overflow-x-auto sm:block">
      <table className="w-full min-w-[32rem] text-start text-sm">
        <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="pb-3 pe-4">{t(locale, "inventory.product")}</th>
            <th className="pb-3 pe-4 text-end">{t(locale, "inventory.warehouse")}</th>
            <th className="pb-3 pe-4 text-end">{t(locale, "inventory.market")}</th>
            <th className="pb-3 text-end">{t(locale, "inventory.total")}</th>
          </tr>
        </thead>
        <tbody>
          {products.length === 0 ? (
            <tr><td className="pt-4 text-slate-500" colSpan={4}>{t(locale, "inventory.noActiveProducts")}</td></tr>
          ) : products.map((product) => (
            <tr className="border-b border-slate-100 last:border-0" key={product.id}>
              <td className="py-3 pe-4 font-medium text-slate-900">{product.name}</td>
              <td className="py-3 pe-4 text-end font-semibold text-slate-900">{formatQuantity(product.quantityInStock, locale)}</td>
              <td className="py-3 pe-4 text-end font-semibold text-slate-900">{formatQuantity(product.quantityInMarket, locale)}</td>
              <td className="py-3 text-end font-semibold text-slate-900">{formatQuantity(product.quantityOnHand, locale)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CorrectionDetails({ csrfToken, locale, transaction }: CorrectionDetailsProps) {
  const summary = transaction.hasCorrection
    ? t(locale, "inventory.correctedTo", { quantity: formatQuantity(transaction.currentQuantityAbs, locale) })
    : t(locale, "inventory.correctQuantity");

  return (
    <details className="min-w-0">
      <summary className="cursor-pointer rounded-lg py-2 font-medium text-slate-700 underline-offset-4 hover:underline">{summary}</summary>
      {transaction.correctionHistory.length > 0 ? (
        <div className="mt-2 border-b border-slate-200 pb-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t(locale, "inventory.correctionHistory")}</p>
          <ol className="mt-2 space-y-3">
            {transaction.correctionHistory.map((correction) => (
              <li className="rounded-lg border border-slate-200 bg-white p-3 text-xs leading-5" key={correction.id}>
                <p className="font-medium text-slate-800">
                  {correctionSummary(correction.oldQuantityAbs, correction.oldNote, locale)} <span className="text-slate-400">→</span> {correctionSummary(correction.newQuantityAbs, correction.newNote, locale)}
                </p>
                <p className="mt-1 text-slate-600">{correction.reason}</p>
                <p className="mt-1 text-slate-500">{t(locale, "inventory.recordedBy", { name: correction.createdByDisplayName, when: formatWhen(correction.createdAt, locale) })}</p>
                <p className="mt-1 text-slate-500">{correction.previousCorrectionId ? t(locale, "inventory.continuesCorrection") : t(locale, "inventory.firstCorrection")}</p>
                <p className={correction.compensationTransactionId ? "mt-1 text-emerald-700" : "mt-1 text-amber-700"}>
                  {correction.compensationTransactionId ? t(locale, "inventory.compensationRecorded") : t(locale, "inventory.compensationIncomplete")}
                </p>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
      <form action={createInventoryCorrectionAction} className="mt-3 space-y-3 rounded-lg bg-slate-50 p-3">
        <input name="csrfToken" type="hidden" value={csrfToken} />
        <input name="transactionId" type="hidden" value={transaction.id} />
        <input name="idempotencyKey" type="hidden" value={crypto.randomUUID()} />
        <label className="block text-xs font-medium text-slate-700">
          {t(locale, "inventory.correctQuantity")}
          <input className="mt-1 min-h-11 w-full rounded-md border border-slate-300 px-2 py-1.5 text-base sm:text-sm" name="quantity" type="number" min="1" step="1" defaultValue={transaction.currentQuantityAbs} required />
        </label>
        <label className="block text-xs font-medium text-slate-700">
          {t(locale, "inventory.correctedNote")}
          <textarea className="mt-1 min-h-16 w-full rounded-md border border-slate-300 px-2 py-1.5 text-base sm:text-sm" name="note" maxLength={2_000} defaultValue={transaction.currentNote ?? ""} />
        </label>
        <label className="block text-xs font-medium text-slate-700">
          {t(locale, "inventory.reason")}
          <textarea className="mt-1 min-h-16 w-full rounded-md border border-slate-300 px-2 py-1.5 text-base sm:text-sm" name="reason" maxLength={1_000} required />
        </label>
        <p className="text-xs leading-5 text-slate-500">{t(locale, "inventory.correctionHelp")}</p>
        <button className="min-h-11 rounded-md bg-slate-950 px-3 py-2 text-xs font-medium text-white" type="submit">{t(locale, "inventory.saveCorrection")}</button>
      </form>
    </details>
  );
}

function TransactionCard({ csrfToken, locale, transaction }: CorrectionDetailsProps) {
  const changeClass = transaction.quantityDelta > 0 ? "text-emerald-700" : "text-red-700";

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate font-semibold text-slate-950">{transaction.productName}</h3>
          <p className="mt-1 text-sm text-slate-600">{t(locale, `types.${transaction.transactionType}`)} · {t(locale, `locations.${transaction.location}`)}</p>
          {transaction.entryKind === "CORRECTION_COMPENSATION" ? <p className="mt-1 text-xs text-amber-700">{t(locale, "inventory.compensation")}</p> : null}
          {transaction.transactionType === "IN_MARKET" && transaction.entryKind === "ORIGINAL" ? <p className="mt-1 text-xs text-slate-500">{t(locale, "inventory.inMarketHint")}</p> : null}
        </div>
        <p className={`shrink-0 text-lg font-bold ${changeClass}`}>
          {transaction.quantityDelta > 0 ? "+" : ""}{formatQuantity(transaction.quantityDelta, locale)}
        </p>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-slate-100 pt-3 text-sm">
        <div>
          <dt className="text-slate-500">{t(locale, "inventory.when")}</dt>
          <dd className="mt-0.5 text-slate-700">{formatWhen(transaction.occurredAt, locale)}</dd>
        </div>
        <div>
          <dt className="text-slate-500">{t(locale, "inventory.expiry")}</dt>
          <dd className="mt-0.5 text-slate-700">{transaction.expiresAt ? formatAppDateOnly(transaction.expiresAt, numberLocale(locale)) : "—"}</dd>
        </div>
      </dl>
      {transaction.note ? <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">{transaction.note}</p> : null}
      <div className="mt-3 border-t border-slate-100 pt-2">
        {transaction.entryKind === "ORIGINAL" ? (
          <CorrectionDetails csrfToken={csrfToken} locale={locale} transaction={transaction} />
        ) : <span className="text-xs text-slate-500">{t(locale, "inventory.linkedOriginal")}</span>}
      </div>
    </article>
  );
}

function TransactionTable({ csrfToken, locale, transactions }: { csrfToken: string; locale: Locale; transactions: InventoryTransaction[] }) {
  return (
    <div className="mt-5 hidden overflow-x-auto sm:block">
      <table className="w-full min-w-[80rem] text-start text-sm">
        <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="pb-3 pe-4">{t(locale, "inventory.when")}</th>
            <th className="pb-3 pe-4">{t(locale, "inventory.product")}</th>
            <th className="pb-3 pe-4">{t(locale, "inventory.type")}</th>
            <th className="pb-3 pe-4">{t(locale, "inventory.place")}</th>
            <th className="pb-3 pe-4 text-end">{t(locale, "inventory.change")}</th>
            <th className="pb-3 pe-4">{t(locale, "inventory.expiry")}</th>
            <th className="pb-3 pe-4">{t(locale, "inventory.note")}</th>
            <th className="pb-3">{t(locale, "inventory.correction")}</th>
          </tr>
        </thead>
        <tbody>
          {transactions.length === 0 ? (
            <tr><td className="pt-4 text-slate-500" colSpan={8}>{t(locale, "inventory.noLedger")}</td></tr>
          ) : transactions.map((transaction) => (
            <tr className="border-b border-slate-100 align-top last:border-0" key={transaction.id}>
              <td className="whitespace-nowrap py-3 pe-4 text-slate-600">{formatWhen(transaction.occurredAt, locale)}</td>
              <td className="py-3 pe-4 font-medium text-slate-900">{transaction.productName}</td>
              <td className="py-3 pe-4 text-slate-700">
                <span className="block">{t(locale, `types.${transaction.transactionType}`)}</span>
                {transaction.entryKind === "CORRECTION_COMPENSATION" ? <span className="text-xs text-amber-700">{t(locale, "inventory.compensation")}</span> : null}
                {transaction.transactionType === "IN_MARKET" && transaction.entryKind === "ORIGINAL" ? <span className="text-xs text-slate-500">{t(locale, "inventory.inMarketHint")}</span> : null}
              </td>
              <td className="py-3 pe-4 text-slate-700">{t(locale, `locations.${transaction.location}`)}</td>
              <td className={`py-3 pe-4 text-end font-semibold ${transaction.quantityDelta > 0 ? "text-emerald-700" : "text-red-700"}`}>
                {transaction.quantityDelta > 0 ? "+" : ""}{formatQuantity(transaction.quantityDelta, locale)}
              </td>
              <td className="py-3 pe-4 text-slate-600">{transaction.expiresAt ? formatAppDateOnly(transaction.expiresAt, numberLocale(locale)) : "—"}</td>
              <td className="py-3 pe-4 text-slate-600">{transaction.note ?? "—"}</td>
              <td className="py-3">
                {transaction.entryKind === "ORIGINAL" ? (
                  <CorrectionDetails csrfToken={csrfToken} locale={locale} transaction={transaction} />
                ) : <span className="text-xs text-slate-500">{t(locale, "inventory.linkedOriginal")}</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function InventoryPage({ searchParams }: InventoryPageProps) {
  const locale = await getRequestLocale();
  const authContext = await getServerAuthContext("/inventory");
  const messages = await searchParams;

  if (!authContext.user) {
    return (
      <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-4 py-8 sm:px-6 sm:py-16">
        <div className="flex items-center justify-between gap-4">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500">{t(locale, "inventory.kicker")}</p>
          <LocaleToggle locale={locale} nextPath="/inventory" />
        </div>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">{t(locale, "inventory.signInTitle")}</h1>
        <p className="mt-4 text-base leading-7 text-slate-600 sm:text-lg sm:leading-8">{t(locale, "inventory.signInBody")}</p>
        <div className="mt-8 grid gap-3 sm:flex sm:flex-wrap">
          <Link className="rounded-xl bg-slate-950 px-4 py-3 text-center text-sm font-medium text-white" href="/login?next=/inventory">{t(locale, "nav.signIn")}</Link>
          <Link className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-center text-sm font-medium text-slate-700" href="/">{t(locale, "nav.returnHome")}</Link>
        </div>
      </main>
    );
  }

  const inventory = await getInventory(authContext.db);
  const csrfToken = getCookie(authContext.request, CSRF_COOKIE_NAME) ?? "";
  const notice = queryMessage(messages.notice);
  const error = queryMessage(messages.error);
  const defaultOccurredAt = getAppDateTimeLocalValue();
  const fieldClass = "mt-2 min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base sm:text-sm";

  return (
    <main className="mx-auto min-h-screen max-w-6xl px-4 py-5 sm:px-6 sm:py-12">
      <header className="relative border-b border-emerald-200 pb-5 before:absolute before:-top-5 before:start-0 before:h-1 before:w-24 before:rounded-full before:bg-emerald-500 sm:pb-8">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700 sm:text-sm">{t(locale, "brand.name")}</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950 sm:mt-3 sm:text-4xl">{t(locale, "inventory.title")}</h1>
            <p className="mt-2 truncate text-sm text-slate-600">{t(locale, "auth.signedInAs", { name: authContext.user.displayName, role: roleLabel(locale, authContext.user.role) })}</p>
          </div>
          <div className="hidden items-center gap-4 sm:flex">
            <nav className="flex gap-4 text-sm font-medium text-slate-600">
              <Link className="underline-offset-4 hover:text-slate-950 hover:underline" href="/catalog">{t(locale, "nav.catalog")}</Link>
              <Link className="underline-offset-4 hover:text-slate-950 hover:underline" href="/">{t(locale, "nav.home")}</Link>
            </nav>
            <LocaleToggle locale={locale} nextPath="/inventory" />
            <AuthNav csrfToken={csrfToken} displayName={authContext.user.displayName} locale={locale} />
          </div>
        </div>
        <div className="mt-4 flex items-center justify-between gap-3 sm:hidden">
          <div className="flex items-center gap-2">
            <LocaleToggle locale={locale} nextPath="/inventory" />
            <Link className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700" href="/catalog">{t(locale, "nav.catalog")}</Link>
          </div>
          <AuthNav csrfToken={csrfToken} displayName={authContext.user.displayName} locale={locale} />
        </div>
        <nav aria-label={t(locale, "inventory.title")} className="mt-4 grid grid-cols-2 gap-2 sm:hidden">
          <a className="rounded-xl bg-emerald-600 px-3 py-3 text-center text-sm font-semibold text-white shadow-sm shadow-emerald-200" href="#stock">{t(locale, "inventory.currentStock")}</a>
          <a className="rounded-xl border border-slate-300 bg-white px-3 py-3 text-center text-sm font-semibold text-slate-700" href="#record">{t(locale, "inventory.recordMovement")}</a>
        </nav>
      </header>

      {notice ? <p className="mt-5 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">{notice}</p> : null}
      {error ? <p className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p> : null}

      <section className="mt-6 rounded-2xl border border-emerald-100 bg-white p-4 shadow-sm sm:mt-8 sm:p-6" id="stock">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-slate-950 sm:text-2xl">{t(locale, "inventory.currentStock")}</h2>
          </div>
          <a className="text-sm font-medium text-slate-600 underline-offset-4 hover:text-slate-950 hover:underline sm:hidden" href="#history">{t(locale, "inventory.recentLedger")}</a>
        </div>
        <StockCards locale={locale} products={inventory.products} />
        <StockTable locale={locale} products={inventory.products} />
      </section>

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:mt-8 sm:p-6" id="record">
        <form action={createInventoryTransactionAction}>
          <input name="csrfToken" type="hidden" value={csrfToken} />
          <input name="idempotencyKey" type="hidden" value={crypto.randomUUID()} />
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold text-slate-950 sm:text-2xl">{t(locale, "inventory.recordMovement")}</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">{t(locale, "inventory.recordMovementHelp")}</p>
            </div>
            <a className="text-sm text-slate-500 underline-offset-4 hover:underline sm:hidden" href="#stock">{t(locale, "inventory.currentStock")}</a>
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-medium text-slate-700">
              {t(locale, "inventory.product")}
              <select className={fieldClass} name="productId" required defaultValue="">
                <option disabled value="">{t(locale, "inventory.chooseProduct")}</option>
                {inventory.products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
              </select>
            </label>
            <label className="block text-sm font-medium text-slate-700">
              {t(locale, "inventory.type")}
              <select className={fieldClass} name="transactionType" required defaultValue="IN_STOCK">
                {INVENTORY_TRANSACTION_TYPES.map((transactionType) => <option key={transactionType} value={transactionType}>{t(locale, `types.${transactionType}`)}</option>)}
              </select>
            </label>
            <label className="block text-sm font-medium text-slate-700">
              {t(locale, "inventory.quantity")}
              <input className={fieldClass} name="quantity" type="number" min="1" step="1" required />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              {t(locale, "inventory.adjustmentDirection")}
              <select className={fieldClass} name="adjustmentDirection" defaultValue="increase">
                <option value="increase">{t(locale, "inventory.increase")}</option>
                <option value="decrease">{t(locale, "inventory.decrease")}</option>
              </select>
            </label>
            <label className="block text-sm font-medium text-slate-700">
              {t(locale, "inventory.location")}
              <select className={fieldClass} name="location" defaultValue="WAREHOUSE">
                {INVENTORY_LOCATIONS.map((location) => <option key={location} value={location}>{t(locale, `locations.${location}`)}</option>)}
              </select>
              <span className="mt-2 block text-xs font-normal leading-5 text-slate-500">{t(locale, "inventory.locationHelp")}</span>
            </label>
            <label className="block text-sm font-medium text-slate-700">
              {t(locale, "inventory.expiresAt")}
              <input className={fieldClass} name="expiresAt" type="date" />
            </label>
            <label className="block text-sm font-medium text-slate-700 sm:col-span-2">
              {t(locale, "inventory.occurredAt")}
              <input className={fieldClass} name="occurredAt" type="datetime-local" defaultValue={defaultOccurredAt} required />
            </label>
            <label className="block text-sm font-medium text-slate-700 sm:col-span-2">
              {t(locale, "inventory.note")}
              <textarea className={`${fieldClass} min-h-24`} name="note" maxLength={2_000} />
            </label>
          </div>
          <button className="mt-5 min-h-12 w-full rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300 sm:w-auto" disabled={inventory.products.length === 0} type="submit">
            {t(locale, "inventory.submit")}
          </button>
          {inventory.products.length === 0 ? <p className="mt-3 text-sm text-slate-500">{t(locale, "inventory.noProducts")}</p> : null}
        </form>
      </section>

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:mt-10 sm:p-6" id="history">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-slate-950 sm:text-2xl">{t(locale, "inventory.recentLedger")}</h2>
          </div>
          <a className="text-sm text-slate-500 underline-offset-4 hover:underline sm:hidden" href="#stock">{t(locale, "inventory.currentStock")}</a>
        </div>
        <div className="mt-5 grid gap-3 sm:hidden">
          {inventory.transactions.length === 0 ? <p className="text-sm text-slate-500">{t(locale, "inventory.noLedger")}</p> : inventory.transactions.map((transaction) => (
            <TransactionCard csrfToken={csrfToken} key={transaction.id} locale={locale} transaction={transaction} />
          ))}
        </div>
        <TransactionTable csrfToken={csrfToken} locale={locale} transactions={inventory.transactions} />
      </section>
    </main>
  );
}
