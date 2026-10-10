import SignInGate from "@/app/components/sign-in-gate";
import WorkspaceChrome from "@/app/components/workspace-chrome";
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

function sumQuantity(products: InventoryProduct[], read: (product: InventoryProduct) => number) {
  return products.reduce((total, product) => total + read(product), 0);
}

function StockLines({ products, locale }: { products: InventoryProduct[]; locale: Locale }) {
  if (products.length === 0) {
    return <p className="empty">{t(locale, "inventory.noActiveProducts")}</p>;
  }

  return (
    <div className="lines">
      {products.map((product) => (
        <article className="line" key={product.id}>
          <div>
            <strong>{product.name}</strong>
            <br />
            <em>
              {t(locale, "inventory.warehouse")} {formatQuantity(product.quantityInStock, locale)}
              {" · "}
              {t(locale, "inventory.market")} {formatQuantity(product.quantityInMarket, locale)}
            </em>
          </div>
          <strong className="num">{formatQuantity(product.quantityOnHand, locale)}</strong>
        </article>
      ))}
    </div>
  );
}

function StockTable({ products, locale }: { products: InventoryProduct[]; locale: Locale }) {
  return (
    <table className="desk-table">
      <thead>
        <tr>
          <th>{t(locale, "inventory.product")}</th>
          <th className="num">{t(locale, "inventory.warehouse")}</th>
          <th className="num">{t(locale, "inventory.market")}</th>
          <th className="num">{t(locale, "inventory.total")}</th>
        </tr>
      </thead>
      <tbody>
        {products.length === 0 ? (
          <tr><td colSpan={4}>{t(locale, "inventory.noActiveProducts")}</td></tr>
        ) : products.map((product) => (
          <tr key={product.id}>
            <td>{product.name}</td>
            <td className="num">{formatQuantity(product.quantityInStock, locale)}</td>
            <td className="num">{formatQuantity(product.quantityInMarket, locale)}</td>
            <td className="num">{formatQuantity(product.quantityOnHand, locale)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function CorrectionDetails({ csrfToken, locale, transaction }: CorrectionDetailsProps) {
  const summary = transaction.hasCorrection
    ? t(locale, "inventory.correctedTo", { quantity: formatQuantity(transaction.currentQuantityAbs, locale) })
    : t(locale, "inventory.correctQuantity");

  return (
    <details>
      <summary>{summary}</summary>
      {transaction.correctionHistory.length > 0 ? (
        <div>
          <p className="hint">{t(locale, "inventory.correctionHistory")}</p>
          <ol>
            {transaction.correctionHistory.map((correction) => (
              <li key={correction.id}>
                <p>
                  {correctionSummary(correction.oldQuantityAbs, correction.oldNote, locale)} → {correctionSummary(correction.newQuantityAbs, correction.newNote, locale)}
                </p>
                <p>{correction.reason}</p>
                <p className="muted">{t(locale, "inventory.recordedBy", { name: correction.createdByDisplayName, when: formatWhen(correction.createdAt, locale) })}</p>
                <p className="muted">{correction.previousCorrectionId ? t(locale, "inventory.continuesCorrection") : t(locale, "inventory.firstCorrection")}</p>
                <p className={correction.compensationTransactionId ? "up" : "down"}>
                  {correction.compensationTransactionId ? t(locale, "inventory.compensationRecorded") : t(locale, "inventory.compensationIncomplete")}
                </p>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
      <form action={createInventoryCorrectionAction} className="stack correction">
        <input name="csrfToken" type="hidden" value={csrfToken} />
        <input name="transactionId" type="hidden" value={transaction.id} />
        <input name="idempotencyKey" type="hidden" value={crypto.randomUUID()} />
        <label>
          {t(locale, "inventory.correctQuantity")}
          <input name="quantity" type="number" min="1" step="1" defaultValue={transaction.currentQuantityAbs} required />
        </label>
        <label>
          {t(locale, "inventory.correctedNote")}
          <textarea name="note" maxLength={2_000} defaultValue={transaction.currentNote ?? ""} />
        </label>
        <label>
          {t(locale, "inventory.reason")}
          <textarea name="reason" maxLength={1_000} required />
        </label>
        <p className="hint">{t(locale, "inventory.correctionHelp")}</p>
        <button className="btn btn-line" type="submit">{t(locale, "inventory.saveCorrection")}</button>
      </form>
    </details>
  );
}

function TransactionCard({ csrfToken, locale, transaction }: CorrectionDetailsProps) {
  const changeClass = transaction.quantityDelta > 0 ? "up" : "down";

  return (
    <article className="line">
      <div>
        <strong>{transaction.productName}</strong>
        <br />
        <em>
          {t(locale, `types.${transaction.transactionType}`)} · {t(locale, `locations.${transaction.location}`)}
          {" · "}
          {formatWhen(transaction.occurredAt, locale)}
        </em>
        {transaction.entryKind === "CORRECTION_COMPENSATION" ? <span className="sub">{t(locale, "inventory.compensation")}</span> : null}
        {transaction.transactionType === "IN_MARKET" && transaction.entryKind === "ORIGINAL" ? <span className="sub">{t(locale, "inventory.inMarketHint")}</span> : null}
        {transaction.note ? <span className="sub">{transaction.note}</span> : null}
      </div>
      <strong className={`num ${changeClass}`}>
        {transaction.quantityDelta > 0 ? "+" : ""}{formatQuantity(transaction.quantityDelta, locale)}
      </strong>
      <div className="correction">
        {transaction.entryKind === "ORIGINAL" ? (
          <CorrectionDetails csrfToken={csrfToken} locale={locale} transaction={transaction} />
        ) : <span className="hint">{t(locale, "inventory.linkedOriginal")}</span>}
      </div>
    </article>
  );
}

function TransactionTable({ csrfToken, locale, transactions }: { csrfToken: string; locale: Locale; transactions: InventoryTransaction[] }) {
  return (
    <div className="ledger-table">
      <table>
        <thead>
          <tr>
            <th>{t(locale, "inventory.when")}</th>
            <th>{t(locale, "inventory.product")}</th>
            <th>{t(locale, "inventory.type")}</th>
            <th>{t(locale, "inventory.place")}</th>
            <th className="num">{t(locale, "inventory.change")}</th>
            <th>{t(locale, "inventory.expiry")}</th>
            <th>{t(locale, "inventory.note")}</th>
            <th>{t(locale, "inventory.correction")}</th>
          </tr>
        </thead>
        <tbody>
          {transactions.length === 0 ? (
            <tr><td colSpan={8}>{t(locale, "inventory.noLedger")}</td></tr>
          ) : transactions.map((transaction) => (
            <tr key={transaction.id}>
              <td>{formatWhen(transaction.occurredAt, locale)}</td>
              <td>{transaction.productName}</td>
              <td>
                <span>{t(locale, `types.${transaction.transactionType}`)}</span>
                {transaction.entryKind === "CORRECTION_COMPENSATION" ? <span className="sub">{t(locale, "inventory.compensation")}</span> : null}
                {transaction.transactionType === "IN_MARKET" && transaction.entryKind === "ORIGINAL" ? <span className="sub">{t(locale, "inventory.inMarketHint")}</span> : null}
              </td>
              <td>{t(locale, `locations.${transaction.location}`)}</td>
              <td className={`num ${transaction.quantityDelta > 0 ? "up" : "down"}`}>
                {transaction.quantityDelta > 0 ? "+" : ""}{formatQuantity(transaction.quantityDelta, locale)}
              </td>
              <td>{transaction.expiresAt ? formatAppDateOnly(transaction.expiresAt, numberLocale(locale)) : "—"}</td>
              <td>{transaction.note ?? "—"}</td>
              <td>
                {transaction.entryKind === "ORIGINAL" ? (
                  <CorrectionDetails csrfToken={csrfToken} locale={locale} transaction={transaction} />
                ) : <span className="hint">{t(locale, "inventory.linkedOriginal")}</span>}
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
      <SignInGate
        body={t(locale, "inventory.signInBody")}
        locale={locale}
        nextPath="/inventory"
        signInHref="/login?next=/inventory"
        title={t(locale, "inventory.signInTitle")}
      />
    );
  }

  const inventory = await getInventory(authContext.db);
  const csrfToken = getCookie(authContext.request, CSRF_COOKIE_NAME) ?? "";
  const notice = queryMessage(messages.notice);
  const error = queryMessage(messages.error);
  const defaultOccurredAt = getAppDateTimeLocalValue();
  const warehouseTotal = sumQuantity(inventory.products, (product) => product.quantityInStock);
  const marketTotal = sumQuantity(inventory.products, (product) => product.quantityInMarket);
  const onHandTotal = sumQuantity(inventory.products, (product) => product.quantityOnHand);

  return (
    <main className="workspace">
      <WorkspaceChrome
        csrfToken={csrfToken}
        current="stock"
        displayName={authContext.user.displayName}
        locale={locale}
        nextPath="/inventory"
      />
      <p className="who">{t(locale, "auth.signedInAs", { name: authContext.user.displayName, role: roleLabel(locale, authContext.user.role) })}</p>
      {notice ? <p className="banner notice" role="status">{notice}</p> : null}
      {error ? <p className="banner alert" role="alert">{error}</p> : null}

      <div className="desk">
        <div>
          <section aria-label={t(locale, "inventory.currentStock")} className="balances">
            <article>
              <p className="place">{t(locale, "inventory.warehouse")}</p>
              <p className="figure">{formatQuantity(warehouseTotal, locale)}</p>
            </article>
            <article>
              <p className="place">{t(locale, "inventory.market")}</p>
              <p className="figure">{formatQuantity(marketTotal, locale)}</p>
            </article>
            <article className="onhand">
              <p className="place">{t(locale, "inventory.onHand")}</p>
              <p className="figure">{formatQuantity(onHandTotal, locale)}</p>
            </article>
          </section>
          <StockLines locale={locale} products={inventory.products} />
          <StockTable locale={locale} products={inventory.products} />
        </div>
        <aside className="tray" id="record">
          <form action={createInventoryTransactionAction}>
            <input name="csrfToken" type="hidden" value={csrfToken} />
            <input name="idempotencyKey" type="hidden" value={crypto.randomUUID()} />
            <h2>{t(locale, "inventory.recordMovement")}</h2>
            <p className="help">{t(locale, "inventory.recordMovementHelp")}</p>
            <div className="stack">
              <label>
                {t(locale, "inventory.product")}
                <select name="productId" required defaultValue="">
                  <option disabled value="">{t(locale, "inventory.chooseProduct")}</option>
                  {inventory.products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
                </select>
              </label>
              <label>
                {t(locale, "inventory.type")}
                <select name="transactionType" required defaultValue="IN_STOCK">
                  {INVENTORY_TRANSACTION_TYPES.map((transactionType) => <option key={transactionType} value={transactionType}>{t(locale, `types.${transactionType}`)}</option>)}
                </select>
              </label>
              <label>
                {t(locale, "inventory.quantity")}
                <input name="quantity" type="number" min="1" step="1" required />
              </label>
              <label>
                {t(locale, "inventory.adjustmentDirection")}
                <select name="adjustmentDirection" defaultValue="increase">
                  <option value="increase">{t(locale, "inventory.increase")}</option>
                  <option value="decrease">{t(locale, "inventory.decrease")}</option>
                </select>
              </label>
              <label>
                {t(locale, "inventory.location")}
                <select name="location" defaultValue="WAREHOUSE">
                  {INVENTORY_LOCATIONS.map((location) => <option key={location} value={location}>{t(locale, `locations.${location}`)}</option>)}
                </select>
                <span className="hint">{t(locale, "inventory.locationHelp")}</span>
              </label>
              <label>
                {t(locale, "inventory.expiresAt")}
                <input name="expiresAt" type="date" />
              </label>
              <label>
                {t(locale, "inventory.occurredAt")}
                <input name="occurredAt" type="datetime-local" defaultValue={defaultOccurredAt} required />
              </label>
              <label>
                {t(locale, "inventory.note")}
                <textarea name="note" maxLength={2_000} />
              </label>
              <button className="btn btn-green" disabled={inventory.products.length === 0} type="submit">
                {t(locale, "inventory.submit")}
              </button>
              {inventory.products.length === 0 ? <p className="help">{t(locale, "inventory.noProducts")}</p> : null}
            </div>
          </form>
        </aside>
      </div>

      <section className="ledger" id="history">
        <h2>{t(locale, "inventory.recentLedger")}</h2>
        <div className="ledger-cards">
          {inventory.transactions.length === 0 ? <p className="empty">{t(locale, "inventory.noLedger")}</p> : inventory.transactions.map((transaction) => (
            <TransactionCard csrfToken={csrfToken} key={transaction.id} locale={locale} transaction={transaction} />
          ))}
        </div>
        <TransactionTable csrfToken={csrfToken} locale={locale} transactions={inventory.transactions} />
      </section>
    </main>
  );
}
