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
  INVENTORY_TRANSACTION_TYPES
} from "@/lib/inventory/service";
import { getRequestLocale } from "@/lib/locale";
import { APP_TIME_ZONE, formatAppDateOnly, getAppDateTimeLocalValue } from "@/lib/timezone";

type InventoryPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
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

export default async function InventoryPage({ searchParams }: InventoryPageProps) {
  const locale = await getRequestLocale();
  const authContext = await getServerAuthContext("/inventory");
  const messages = await searchParams;

  if (!authContext.user) {
    return (
      <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6 py-16">
        <div className="flex items-center justify-between gap-4">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500">{t(locale, "inventory.kicker")}</p>
          <LocaleToggle locale={locale} nextPath="/inventory" />
        </div>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight text-slate-950">{t(locale, "inventory.signInTitle")}</h1>
        <p className="mt-4 text-lg leading-8 text-slate-600">{t(locale, "inventory.signInBody")}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link className="rounded-lg bg-slate-950 px-4 py-2.5 text-sm font-medium text-white" href="/login?next=/inventory">{t(locale, "nav.signIn")}</Link>
          <Link className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700" href="/">{t(locale, "nav.returnHome")}</Link>
        </div>
      </main>
    );
  }

  const inventory = await getInventory(authContext.db);
  const csrfToken = getCookie(authContext.request, CSRF_COOKIE_NAME) ?? "";
  const notice = queryMessage(messages.notice);
  const error = queryMessage(messages.error);
  const defaultOccurredAt = getAppDateTimeLocalValue();

  return (
    <main className="mx-auto min-h-screen max-w-6xl px-6 py-12">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-8">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-700">{t(locale, "brand.name")}</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight text-slate-950">{t(locale, "inventory.title")}</h1>
          <p className="mt-2 text-slate-600">{t(locale, "auth.signedInAs", { name: authContext.user.displayName, role: roleLabel(locale, authContext.user.role) })}</p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <nav className="flex gap-4 text-sm font-medium text-slate-600">
            <Link className="underline-offset-4 hover:text-slate-950 hover:underline" href="/catalog">{t(locale, "nav.catalog")}</Link>
            <Link className="underline-offset-4 hover:text-slate-950 hover:underline" href="/">{t(locale, "nav.home")}</Link>
          </nav>
          <LocaleToggle locale={locale} nextPath="/inventory" />
          <AuthNav csrfToken={csrfToken} displayName={authContext.user.displayName} locale={locale} />
        </div>
      </header>

      {notice ? <p className="mt-6 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</p> : null}
      {error ? <p className="mt-6 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p> : null}

      <section className="mt-8 grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <form action={createInventoryTransactionAction} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <input name="csrfToken" type="hidden" value={csrfToken} />
          <input name="idempotencyKey" type="hidden" value={crypto.randomUUID()} />
          <h2 className="text-xl font-semibold text-slate-950">{t(locale, "inventory.recordMovement")}</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">{t(locale, "inventory.recordMovementHelp")}</p>
          <label className="mt-5 block text-sm font-medium text-slate-700">
            {t(locale, "inventory.product")}
            <select className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5" name="productId" required defaultValue="">
              <option disabled value="">{t(locale, "inventory.chooseProduct")}</option>
              {inventory.products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
            </select>
          </label>
          <label className="mt-4 block text-sm font-medium text-slate-700">
            {t(locale, "inventory.type")}
            <select className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5" name="transactionType" required defaultValue="IN_STOCK">
              {INVENTORY_TRANSACTION_TYPES.map((transactionType) => (
                <option key={transactionType} value={transactionType}>{t(locale, `types.${transactionType}`)}</option>
              ))}
            </select>
          </label>
          <label className="mt-4 block text-sm font-medium text-slate-700">
            {t(locale, "inventory.quantity")}
            <input className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5" name="quantity" type="number" min="1" step="1" required />
          </label>
          <label className="mt-4 block text-sm font-medium text-slate-700">
            {t(locale, "inventory.adjustmentDirection")}
            <select className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5" name="adjustmentDirection" defaultValue="increase">
              <option value="increase">{t(locale, "inventory.increase")}</option>
              <option value="decrease">{t(locale, "inventory.decrease")}</option>
            </select>
          </label>
          <label className="mt-4 block text-sm font-medium text-slate-700">
            {t(locale, "inventory.location")}
            <select className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5" name="location" defaultValue="WAREHOUSE">
              {INVENTORY_LOCATIONS.map((location) => (
                <option key={location} value={location}>{t(locale, `locations.${location}`)}</option>
              ))}
            </select>
            <span className="mt-2 block text-xs font-normal leading-5 text-slate-500">{t(locale, "inventory.locationHelp")}</span>
          </label>
          <label className="mt-4 block text-sm font-medium text-slate-700">
            {t(locale, "inventory.expiresAt")}
            <input className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5" name="expiresAt" type="date" />
          </label>
          <label className="mt-4 block text-sm font-medium text-slate-700">
            {t(locale, "inventory.occurredAt")}
            <input className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5" name="occurredAt" type="datetime-local" defaultValue={defaultOccurredAt} required />
          </label>
          <label className="mt-4 block text-sm font-medium text-slate-700">
            {t(locale, "inventory.note")}
            <textarea className="mt-2 min-h-20 w-full rounded-lg border border-slate-300 px-3 py-2.5" name="note" maxLength={2_000} />
          </label>
          <button className="mt-4 rounded-lg bg-slate-950 px-4 py-2.5 text-sm font-medium text-white disabled:cursor-not-allowed disabled:bg-slate-300" disabled={inventory.products.length === 0} type="submit">
            {t(locale, "inventory.submit")}
          </button>
          {inventory.products.length === 0 ? <p className="mt-3 text-sm text-slate-500">{t(locale, "inventory.noProducts")}</p> : null}
        </form>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-semibold text-slate-950">{t(locale, "inventory.currentStock")}</h2>
          <div className="mt-5 overflow-x-auto">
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
                {inventory.products.length === 0 ? (
                  <tr><td className="pt-4 text-slate-500" colSpan={4}>{t(locale, "inventory.noActiveProducts")}</td></tr>
                ) : inventory.products.map((product) => (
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
        </section>
      </section>

      <section className="mt-10 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-xl font-semibold text-slate-950">{t(locale, "inventory.recentLedger")}</h2>
        <div className="mt-5 overflow-x-auto">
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
              {inventory.transactions.length === 0 ? (
                <tr><td className="pt-4 text-slate-500" colSpan={8}>{t(locale, "inventory.noLedger")}</td></tr>
              ) : inventory.transactions.map((transaction) => (
                <tr className="border-b border-slate-100 align-top last:border-0" key={transaction.id}>
                  <td className="py-3 pe-4 whitespace-nowrap text-slate-600">{formatWhen(transaction.occurredAt, locale)}</td>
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
                      <details className="min-w-64">
                        <summary className="cursor-pointer font-medium text-slate-700">
                          {transaction.hasCorrection
                            ? t(locale, "inventory.correctedTo", { quantity: formatQuantity(transaction.currentQuantityAbs, locale) })
                            : t(locale, "inventory.correctQuantity")}
                        </summary>
                        {transaction.correctionHistory.length > 0 ? (
                          <div className="mt-3 border-b border-slate-200 pb-3">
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
                            <input className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm" name="quantity" type="number" min="1" step="1" defaultValue={transaction.currentQuantityAbs} required />
                          </label>
                          <label className="block text-xs font-medium text-slate-700">
                            {t(locale, "inventory.correctedNote")}
                            <textarea className="mt-1 min-h-16 w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm" name="note" maxLength={2_000} defaultValue={transaction.currentNote ?? ""} />
                          </label>
                          <label className="block text-xs font-medium text-slate-700">
                            {t(locale, "inventory.reason")}
                            <textarea className="mt-1 min-h-16 w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm" name="reason" maxLength={1_000} required />
                          </label>
                          <p className="text-xs leading-5 text-slate-500">{t(locale, "inventory.correctionHelp")}</p>
                          <button className="rounded-md bg-slate-950 px-3 py-2 text-xs font-medium text-white" type="submit">{t(locale, "inventory.saveCorrection")}</button>
                        </form>
                      </details>
                    ) : (
                      <span className="text-xs text-slate-500">{t(locale, "inventory.linkedOriginal")}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
