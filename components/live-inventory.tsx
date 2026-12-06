"use client";
// Finance phase 3: stock and purchasing. Backend: /api/inventory, /api/inventory/movements,
// /api/purchases. Stock values are in the books' currency (server tells us which); purchase
// orders keep the supplier's currency and become bills in Expenses when the goods arrive.
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import Link from "@/components/site-link";
import { useAcc } from "./live-accounting-context";
import { Button, Icon, Modal } from "./ui";

type StockItem = { id: string; name: string; sku: string | null; unit: string | null; price: number; stockQty: number; costPrice: number; reorderLevel: number | null; value: number; low: boolean; negative: boolean };
type Movement = { id: string; productId: string; quantity: number; unitCost: number; type: string; note: string | null; createdAt: string; balance?: number; product?: { name: string; unit: string | null } };
type Overview = { currency: string; items: StockItem[]; untracked: { id: string; name: string }[]; totals: { value: number; low: number; negative: number; openOrders: number }; movements: Movement[] };
type Vendor = { id: string; name: string; phone: string | null; email: string | null; owed: { currency: string; amount: number }[] };
type PoLine = { productId: string | null; description: string; quantity: number; unitCost: number; lineTotal?: number };
type Order = { id: string; number: string; status: string; currency: string; total: number; notes: string | null; expectedAt: string | null; receivedAt: string | null; createdAt: string; vendor: { id: string; name: string; phone: string | null }; items: PoLine[] };
type Product = { id: string; name: string; price: number; unit: string | null; trackStock?: boolean; costPrice?: number };

const CURRENCIES = ["GBP", "EUR", "USD", "TRY", "IRT"];
const q = (n: number) => Math.round(n * 1000) / 1000;
const MOVE_TEXT: Record<string, [string, string]> = { opening: ["موجودی اول", "Opening"], purchase: ["خرید", "Purchase"], sale: ["فروش", "Sale"], adjust: ["اصلاح", "Adjustment"] };
const PO_TEXT: Record<string, [string, string]> = { draft: ["پیش‌نویس", "Draft"], ordered: ["سفارش داده شد", "Ordered"], received: ["دریافت شد", "Received"], cancelled: ["لغو شد", "Cancelled"] };
const OTHER_ACCOUNTS: [string, string, string][] = [
  ["5420", "اقلام مصرفی مهمان", "Guest consumables"],
  ["5400", "نظافت و لاندری", "Cleaning & laundry"],
  ["5410", "تعمیرات و نگهداری", "Repairs & maintenance"],
  ["5300", "قبوض", "Utilities"],
  ["5900", "سایر هزینه‌ها", "Other expenses"],
];

function useT() {
  const { lang, fmt, api, get, act } = useAcc();
  const fa = lang === "fa";
  const t = useCallback((f: string, e: string) => (fa ? f : e), [fa]);
  const dateText = useCallback((d: string | null) => (d ? new Date(d).toLocaleDateString(fa ? "fa-IR" : "en-GB") : "—"), [fa]);
  return { fa, t, fmt, api, get, act, dateText };
}

// ───────────────────────────── Stock ─────────────────────────────

export function InventoryView() {
  const { fa, t, fmt, get, dateText } = useT();
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [counting, setCounting] = useState<StockItem | null>(null);
  const [cardOf, setCardOf] = useState<StockItem | null>(null);
  const [search, setSearch] = useState("");
  const [onlyLow, setOnlyLow] = useState(false);
  const load = useCallback(() => {
    setError("");
    get<Overview>("/api/inventory").then(setData).catch((e) => setError((e as Error).message));
  }, [get]);
  useEffect(load, [load]);

  const rows = useMemo(() => (data?.items ?? []).filter((i) => (!onlyLow || i.low || i.negative) && (!search || `${i.name} ${i.sku || ""}`.toLowerCase().includes(search.toLowerCase()))), [data, onlyLow, search]);
  if (error) return <p role="alert" className="panel">{error}</p>;
  if (!data) return <p className="panel" aria-busy="true">{t("در حال بارگذاری…", "Loading…")}</p>;
  const cur = data.currency;

  return (
    <section className="panel stock-view">
      <div className="acc-chips">
        <span className="inv-chip"><span>{t("ارزش موجودی انبار", "Stock value")}</span><b><bdi>{fmt(data.totals.value, cur)}</bdi></b></span>
        <button type="button" className={`inv-chip stock-chip-btn${onlyLow ? " selected" : ""}`} onClick={() => setOnlyLow((v) => !v)} aria-pressed={onlyLow}>
          <span>{t("رو به اتمام", "Running low")}</span><b>{data.totals.low}</b>
          {data.totals.negative > 0 && <em>{t(`${data.totals.negative} کالا منفی`, `${data.totals.negative} below zero`)}</em>}
        </button>
        <Link className="inv-chip" href="/accounting/purchases"><span>{t("سفارش‌های خرید باز", "Open purchase orders")}</span><b>{data.totals.openOrders}</b></Link>
      </div>

      <div className="domain-toolbar">
        {data.items.length > 0 && <input aria-label={t("جستجوی کالا", "Search products")} placeholder={t("جستجوی نام یا کد کالا", "Search name or SKU")} value={search} onChange={(e) => setSearch(e.target.value)} />}
        <Button variant="primary" onClick={() => setAdding(true)}><Icon name="Plus" size={16} />{t("افزودن کالا به انبار", "Add product to stock")}</Button>
        <Link className="button" href="/accounting/purchases"><Icon name="ShoppingCart" size={16} />{t("سفارش خرید", "Purchase order")}</Link>
      </div>

      {data.items.length === 0 ? (
        <div className="empty-state stock-empty">
          <Icon name="Package" size={28} />
          <h3>{t("هنوز کالایی در انبار ثبت نشده", "No stocked products yet")}</h3>
          <p>{t("کالاهایی را که می‌فروشید یا مصرف می‌کنید اضافه کنید. با هر خرید موجودی بالا می‌رود، با هر فاکتور فروش پایین می‌آید و بهای تمام‌شده خودکار در حسابداری ثبت می‌شود.", "Add the goods you sell or use. Every purchase raises stock, every sales invoice lowers it, and the cost of goods sold is booked automatically.")}</p>
          <Button variant="primary" onClick={() => setAdding(true)}><Icon name="Plus" size={16} />{t("اولین کالا", "First product")}</Button>
        </div>
      ) : (
        <section className="domain-list">
          {rows.map((i) => (
            <article key={i.id} className={`domain-row stock-row${i.negative ? " stock-negative" : i.low ? " stock-low" : ""}`}>
              <div className="inv-main">
                <strong>{i.name} {i.sku && <small>· {i.sku}</small>}</strong>
                <small>{t("میانگین بها", "Avg. cost")} <bdi>{fmt(i.costPrice, cur)}</bdi> · {t("ارزش", "Value")} <bdi>{fmt(i.value, cur)}</bdi>{i.reorderLevel !== null && <> · {t("حد سفارش", "Reorder at")} {i.reorderLevel}</>}</small>
              </div>
              <div className="stock-qty"><b><bdi>{q(i.stockQty)}</bdi></b><small>{i.unit || t("عدد", "pcs")}</small></div>
              <div className="domain-actions">
                {i.negative ? <span className="badge stock-badge-neg">{t("منفی", "Below zero")}</span> : i.low ? <span className="badge stock-badge-low">{t("رو به اتمام", "Low")}</span> : null}
                <Button onClick={() => setCounting(i)}><Icon name="ListChecks" size={15} />{t("شمارش / اصلاح", "Count / adjust")}</Button>
                <Button onClick={() => setCardOf(i)}><Icon name="BookOpen" size={15} />{t("کارت کالا", "Stock card")}</Button>
              </div>
            </article>
          ))}
          {rows.length === 0 && <p className="fine-print">{t("کالایی با این فیلتر نیست.", "Nothing matches this filter.")}</p>}
        </section>
      )}

      {data.movements.length > 0 && (
        <details className="stock-recent">
          <summary>{t("آخرین ورود و خروج‌ها", "Latest stock movements")}</summary>
          <ul>
            {data.movements.slice(0, 20).map((m) => (
              <li key={m.id}><span className={m.quantity > 0 ? "stock-in" : "stock-out"}><bdi>{m.quantity > 0 ? "+" : ""}{q(m.quantity)}</bdi></span> {m.product?.name} · {(MOVE_TEXT[m.type] ?? MOVE_TEXT.adjust)[fa ? 0 : 1]}{m.note ? ` · ${m.note}` : ""} <small>{dateText(m.createdAt)}</small></li>
            ))}
          </ul>
        </details>
      )}
      <p className="fine-print">{t(`ارزش انبار به ${cur} (ارز دفاتر شما) و با روش میانگین موزون محاسبه می‌شود.`, `Stock is valued in ${cur} (your books' currency) at weighted-average cost.`)}</p>

      {adding && <AddProduct currency={cur} untracked={data.untracked} onClose={() => setAdding(false)} onDone={() => { setAdding(false); load(); }} />}
      {counting && <CountStock item={counting} currency={cur} onClose={() => setCounting(null)} onDone={() => { setCounting(null); load(); }} />}
      {cardOf && <StockCard item={cardOf} onClose={() => setCardOf(null)} />}
    </section>
  );
}

function AddProduct({ currency, untracked, onClose, onDone }: { currency: string; untracked: { id: string; name: string }[]; onClose: () => void; onDone: () => void }) {
  const { t, api, act } = useT();
  const [existing, setExisting] = useState("");
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("");
  const [price, setPrice] = useState("");
  const [qty, setQty] = useState("");
  const [cost, setCost] = useState("");
  const [reorder, setReorder] = useState("");
  const [busy, setBusy] = useState(false);
  const valid = (existing || name.trim()) && (!qty || (Number(qty) > 0 && cost !== "" && Number(cost) >= 0));

  async function save() {
    setBusy(true);
    const ok = await act(async () => {
      const reorderLevel = reorder === "" ? undefined : Number(reorder);
      let id = existing;
      if (id) await api(`/api/crm/products/${encodeURIComponent(id)}`, { trackStock: true, reorderLevel }, "PUT");
      else id = (await api<{ product: { id: string } }>("/api/crm/products", { name: name.trim(), unit: unit.trim() || undefined, price: Number(price) || 0, trackStock: true, reorderLevel })).product.id;
      if (qty && Number(qty) > 0) await api("/api/inventory/movements", { type: "opening", productId: id, quantity: Number(qty), unitCost: Number(cost) });
    });
    setBusy(false);
    if (ok) { toast.success(t("کالا به انبار اضافه شد", "Product added to stock")); onDone(); }
  }

  return (
    <Modal title={t("افزودن کالا به انبار", "Add product to stock")} onClose={onClose}>
      <div className="inv-editor-head">
        {untracked.length > 0 && (
          <label>{t("از کالاهای موجود", "From your products")}
            <select value={existing} onChange={(e) => setExisting(e.target.value)}>
              <option value="">{t("— کالای جدید —", "— New product —")}</option>
              {untracked.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
        )}
        {!existing && <>
          <label>{t("نام کالا", "Product name")}<input value={name} onChange={(e) => setName(e.target.value)} autoFocus /></label>
          <label>{t("واحد (عدد، بسته، کیلو…)", "Unit (pcs, pack, kg…)")}<input value={unit} onChange={(e) => setUnit(e.target.value)} /></label>
          <label>{t("قیمت فروش (اختیاری)", "Sale price (optional)")}<input type="number" min={0} value={price} onChange={(e) => setPrice(e.target.value)} /></label>
        </>}
        <label>{t("موجودی فعلی (شمارش‌شده)", "Current stock (counted)")}<input type="number" min={0} value={qty} onChange={(e) => setQty(e.target.value)} /></label>
        <label>{t(`بهای خرید هر واحد (${currency})`, `Cost per unit (${currency})`)}<input type="number" min={0} value={cost} onChange={(e) => setCost(e.target.value)} disabled={!qty} /></label>
        <label>{t("هشدار وقتی کمتر از", "Warn when below")}<input type="number" min={0} value={reorder} onChange={(e) => setReorder(e.target.value)} /></label>
      </div>
      <p className="fine-print">{t("موجودی اول دوره با بهای وارد‌شده در حسابداری به‌عنوان دارایی (موجودی کالا) ثبت می‌شود.", "Opening stock is booked as an asset (Inventory) at the cost you enter.")}</p>
      <div className="flex-wrap"><Button variant="primary" disabled={busy || !valid} onClick={save}><Icon name="Check" size={15} />{t("ذخیره", "Save")}</Button><Button onClick={onClose}>{t("انصراف", "Cancel")}</Button></div>
    </Modal>
  );
}

function CountStock({ item, currency, onClose, onDone }: { item: StockItem; currency: string; onClose: () => void; onDone: () => void }) {
  const { t, fmt, api, act } = useT();
  const [counted, setCounted] = useState(String(q(item.stockQty)));
  const [reason, setReason] = useState("");
  const [reorder, setReorder] = useState(item.reorderLevel === null ? "" : String(item.reorderLevel));
  const [busy, setBusy] = useState(false);
  const diff = counted === "" ? 0 : q(Number(counted) - item.stockQty);

  async function save() {
    setBusy(true);
    const ok = await act(async () => {
      const newReorder = reorder === "" ? null : Number(reorder);
      if (newReorder !== item.reorderLevel) await api(`/api/crm/products/${encodeURIComponent(item.id)}`, { reorderLevel: newReorder }, "PUT");
      if (diff !== 0) await api("/api/inventory/movements", { type: "adjust", productId: item.id, quantity: diff, note: reason.trim() });
    });
    setBusy(false);
    if (ok) { toast.success(t("ثبت شد", "Saved")); onDone(); }
  }

  return (
    <Modal title={`${t("شمارش", "Count")} — ${item.name}`} onClose={onClose}>
      <div className="inv-editor-head">
        <label>{t("در سیستم", "On record")}<input value={q(item.stockQty)} readOnly /></label>
        <label>{t("شمارش واقعی", "Actually counted")}<input type="number" value={counted} onChange={(e) => setCounted(e.target.value)} autoFocus /></label>
        <label>{t("هشدار وقتی کمتر از", "Warn when below")}<input type="number" min={0} value={reorder} onChange={(e) => setReorder(e.target.value)} /></label>
      </div>
      {diff !== 0 && <>
        <p className={diff < 0 ? "stock-out" : "stock-in"}>
          {diff < 0
            ? t(`${-diff} کم است — به ارزش ${fmt(-diff * item.costPrice, currency)} به‌عنوان هزینه ثبت می‌شود.`, `${-diff} missing — ${fmt(-diff * item.costPrice, currency)} is booked as an expense.`)
            : t(`${diff} بیشتر است — به ارزش ${fmt(diff * item.costPrice, currency)} به موجودی اضافه می‌شود.`, `${diff} extra — ${fmt(diff * item.costPrice, currency)} is added to stock.`)}
        </p>
        <label>{t("دلیل (الزامی): شکستگی، مصرف، اشتباه ثبت…", "Reason (required): breakage, used, entry mistake…")}<input value={reason} onChange={(e) => setReason(e.target.value)} /></label>
      </>}
      <div className="flex-wrap"><Button variant="primary" disabled={busy || (diff !== 0 && !reason.trim()) || counted === ""} onClick={save}><Icon name="Check" size={15} />{t("ثبت", "Save")}</Button><Button onClick={onClose}>{t("انصراف", "Cancel")}</Button></div>
    </Modal>
  );
}

function StockCard({ item, onClose }: { item: StockItem; onClose: () => void }) {
  const { fa, t, get, dateText } = useT();
  const [rows, setRows] = useState<Movement[] | null>(null);
  useEffect(() => { get<{ movements: Movement[] }>(`/api/inventory/movements?productId=${encodeURIComponent(item.id)}`).then((d) => setRows(d.movements)).catch(() => setRows([])); }, [get, item.id]);
  return (
    <Modal title={`${t("کارت کالا", "Stock card")} — ${item.name}`} onClose={onClose}>
      {!rows ? <p aria-busy="true">{t("در حال بارگذاری…", "Loading…")}</p> : rows.length === 0 ? <p>{t("هنوز گردشی ندارد.", "No movements yet.")}</p> : (
        <table className="inv-public-lines">
          <thead><tr><th>{t("تاریخ", "Date")}</th><th>{t("نوع", "Type")}</th><th>{t("تعداد", "Qty")}</th><th>{t("مانده", "Balance")}</th><th>{t("شرح", "Note")}</th></tr></thead>
          <tbody>{rows.map((m) => <tr key={m.id}><td>{dateText(m.createdAt)}</td><td>{(MOVE_TEXT[m.type] ?? MOVE_TEXT.adjust)[fa ? 0 : 1]}</td><td className={m.quantity > 0 ? "stock-in" : "stock-out"}><bdi>{m.quantity > 0 ? "+" : ""}{q(m.quantity)}</bdi></td><td><bdi>{m.balance}</bdi></td><td>{m.note || ""}</td></tr>)}</tbody>
        </table>
      )}
    </Modal>
  );
}

// ───────────────────────────── Purchases ─────────────────────────────

const NEW_LINE: PoLine = { productId: null, description: "", quantity: 1, unitCost: 0 };

export function PurchasesView() {
  const { fa, t, fmt, get, api, act, dateText } = useT();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [receiving, setReceiving] = useState<Order | null>(null);
  const [status, setStatus] = useState("open");
  const [addingVendor, setAddingVendor] = useState(false);
  const load = useCallback(() => {
    get<{ orders: Order[]; vendors: Vendor[] }>("/api/purchases").then((d) => { setOrders(d.orders); setVendors(d.vendors); }).catch((e) => setError((e as Error).message));
    get<{ products: Product[] }>("/api/crm/products?activeOnly=1").then((d) => setProducts(d.products || [])).catch(() => setProducts([]));
  }, [get]);
  useEffect(load, [load]);

  const owedTotals = useMemo(() => {
    const m = new Map<string, number>();
    for (const v of vendors) for (const o of v.owed) m.set(o.currency, (m.get(o.currency) || 0) + o.amount);
    return [...m];
  }, [vendors]);
  if (error) return <p role="alert" className="panel">{error}</p>;
  if (!orders) return <p className="panel" aria-busy="true">{t("در حال بارگذاری…", "Loading…")}</p>;
  const shown = orders.filter((o) => (status === "open" ? o.status === "draft" || o.status === "ordered" : !status || o.status === status));

  const setStatusOf = (o: Order, next: string) => act(async () => { await api(`/api/purchases/${encodeURIComponent(o.id)}`, { status: next }, "PATCH"); load(); });
  const remove = (o: Order) => { if (confirm(t("این پیش‌نویس حذف شود؟", "Delete this draft?"))) void act(async () => { await api(`/api/purchases/${encodeURIComponent(o.id)}`, undefined, "DELETE"); load(); }); };
  const whatsapp = (o: Order) => {
    const lines = o.items.map((l) => `• ${l.description} × ${l.quantity}`).join("\n");
    const text = t(`سلام ${o.vendor.name}، سفارش ${o.number}:\n${lines}\n${o.expectedAt ? `تحویل تا ${dateText(o.expectedAt)}\n` : ""}ممنون`, `Hello ${o.vendor.name}, order ${o.number}:\n${lines}\n${o.expectedAt ? `Needed by ${dateText(o.expectedAt)}\n` : ""}Thank you`);
    const phone = (o.vendor.phone || "").replace(/[^\d]/g, "");
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  };

  return (
    <section className="panel stock-view">
      <div className="acc-chips">
        <span className="inv-chip"><span>{t("سفارش‌های باز", "Open orders")}</span><b>{orders.filter((o) => o.status === "draft" || o.status === "ordered").length}</b></span>
        {owedTotals.map(([c, amt]) => <Link key={c} className="inv-chip" href="/accounting/expenses"><span>{t("بدهی به تأمین‌کنندگان", "Owed to suppliers")}</span><b><bdi>{fmt(amt, c)}</bdi></b></Link>)}
      </div>

      <div className="inv-tabs" role="tablist">
        {([["open", "باز", "Open"], ["received", "دریافت‌شده", "Received"], ["cancelled", "لغوشده", "Cancelled"], ["", "همه", "All"]] as const).map(([k, f, e]) => (
          <button key={k} type="button" role="tab" aria-selected={status === k} className={status === k ? "selected" : ""} onClick={() => setStatus(k)}>{t(f, e)}</button>
        ))}
      </div>
      <div className="domain-toolbar">
        <Button variant="primary" onClick={() => setEditing(true)}><Icon name="Plus" size={16} />{t("سفارش خرید جدید", "New purchase order")}</Button>
        <Button onClick={() => setAddingVendor(true)}><Icon name="UserRound" size={16} />{t("تأمین‌کنندهٔ جدید", "New supplier")}</Button>
      </div>

      {editing && <PoEditor vendors={vendors} products={products} onClose={() => setEditing(false)} onDone={() => { setEditing(false); load(); }} />}

      {shown.length === 0 ? (
        <div className="empty-state stock-empty">
          <Icon name="ShoppingCart" size={28} />
          <h3>{status === "open" ? t("سفارش بازی ندارید", "No open orders") : t("چیزی اینجا نیست", "Nothing here")}</h3>
          <p>{t("سفارش خرید بسازید و برای تأمین‌کننده بفرستید. وقتی کالا رسید «دریافت شد» را بزنید: موجودی بالا می‌رود و صورت‌حساب تأمین‌کننده خودکار در هزینه‌ها ثبت می‌شود.", "Create an order and send it to the supplier. When the goods arrive, press Receive: stock goes up and the supplier's bill is recorded in Expenses for you.")}</p>
        </div>
      ) : (
        <section className="domain-list">
          {shown.map((o) => (
            <article key={o.id} className={`domain-row inv-row po-${o.status}`}>
              <div className="inv-main">
                <strong>{o.number} · {o.vendor.name}</strong>
                <small>{o.items.map((l) => `${l.description} × ${l.quantity}`).join("، ")}</small>
                <small>{o.status === "received" ? t(`دریافت: ${dateText(o.receivedAt)}`, `Received ${dateText(o.receivedAt)}`) : o.expectedAt ? t(`تحویل تا ${dateText(o.expectedAt)}`, `Expected ${dateText(o.expectedAt)}`) : t(`ثبت: ${dateText(o.createdAt)}`, `Created ${dateText(o.createdAt)}`)}</small>
                <strong className="inv-amount"><bdi>{fmt(o.total, o.currency)}</bdi></strong>
              </div>
              <div className="domain-actions">
                <span className={`badge po-badge-${o.status}`}>{(PO_TEXT[o.status] ?? PO_TEXT.draft)[fa ? 0 : 1]}</span>
                {(o.status === "draft" || o.status === "ordered") && <Button variant="primary" onClick={() => setReceiving(o)}><Icon name="Check" size={15} />{t("کالا رسید", "Receive")}</Button>}
                {o.status === "draft" && <Button onClick={() => void setStatusOf(o, "ordered")}><Icon name="Send" size={15} />{t("سفارش داده شد", "Mark ordered")}</Button>}
                {(o.status === "draft" || o.status === "ordered") && o.vendor.phone && <Button onClick={() => whatsapp(o)}><Icon name="MessageCircle" size={15} />{t("ارسال در واتساپ", "WhatsApp")}</Button>}
                {o.status === "ordered" && <Button onClick={() => { if (confirm(t("سفارش لغو شود؟", "Cancel this order?"))) void setStatusOf(o, "cancelled"); }}><Icon name="Ban" size={15} />{t("لغو", "Cancel")}</Button>}
                {o.status === "draft" && <Button label={t("حذف", "Delete")} onClick={() => remove(o)}><Icon name="Trash2" size={15} /></Button>}
                {o.status === "received" && <Link className="button" href="/accounting/expenses"><Icon name="Wallet" size={15} />{t("صورت‌حساب در هزینه‌ها", "Bill in Expenses")}</Link>}
              </div>
            </article>
          ))}
        </section>
      )}

      <details className="stock-recent" open={vendors.length > 0 && vendors.length <= 6}>
        <summary>{t(`تأمین‌کنندگان (${vendors.length})`, `Suppliers (${vendors.length})`)}</summary>
        {vendors.length === 0 ? <p className="fine-print">{t("هنوز تأمین‌کننده‌ای ندارید؛ هنگام ساخت سفارش هم می‌توانید اضافه کنید.", "No suppliers yet; you can also add one while creating an order.")}</p> : (
          <ul className="po-vendors">
            {vendors.map((v) => (
              <li key={v.id}><b>{v.name}</b>{v.phone && <> · <a href={`tel:${v.phone}`}><bdi>{v.phone}</bdi></a></>}{v.owed.length > 0 ? <span className="stock-out"> · {t("بدهی", "Owed")} {v.owed.map((o) => fmt(o.amount, o.currency)).join(" + ")}</span> : <span className="fine-print"> · {t("تسویه", "Settled")}</span>}</li>
            ))}
          </ul>
        )}
      </details>

      {receiving && <ReceivePo order={receiving} products={products} onClose={() => setReceiving(null)} onDone={() => { setReceiving(null); load(); }} />}
      {addingVendor && <NewVendor onClose={() => setAddingVendor(false)} onDone={() => { setAddingVendor(false); load(); }} />}
    </section>
  );
}

function PoEditor({ vendors, products, onClose, onDone }: { vendors: Vendor[]; products: Product[]; onClose: () => void; onDone: () => void }) {
  const { t, fmt, api, act } = useT();
  const [vendorId, setVendorId] = useState(vendors[0]?.id || "");
  const [vendorName, setVendorName] = useState("");
  const [vendorPhone, setVendorPhone] = useState("");
  const [currency, setCurrency] = useState("GBP");
  const [expectedAt, setExpectedAt] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<PoLine[]>([NEW_LINE]);
  const [busy, setBusy] = useState(false);
  const update = (i: number, p: Partial<PoLine>) => setLines((prev) => prev.map((l, j) => (j === i ? { ...l, ...p } : l)));
  const total = lines.reduce((s, l) => s + l.quantity * l.unitCost, 0);
  const newVendor = vendorId === "";
  const valid = (newVendor ? vendorName.trim() : true) && lines.every((l) => l.description.trim() && l.quantity > 0 && l.unitCost >= 0);

  async function save(markOrdered: boolean) {
    setBusy(true);
    const ok = await act(async () => {
      const { order } = await api<{ order: { id: string } }>("/api/purchases", { ...(newVendor ? { vendorName, vendorPhone } : { vendorId }), currency, expectedAt: expectedAt || undefined, notes: notes || undefined, items: lines });
      if (markOrdered) await api(`/api/purchases/${encodeURIComponent(order.id)}`, { status: "ordered" }, "PATCH");
    });
    setBusy(false);
    if (ok) { toast.success(t("سفارش ثبت شد", "Order saved")); onDone(); }
  }

  return (
    <section className="panel invoice-editor">
      <div className="row-between"><span className="eyebrow orange-text">{t("سفارش خرید", "PURCHASE ORDER")}</span></div>
      <div className="inv-editor-head">
        <label>{t("تأمین‌کننده", "Supplier")}
          <select value={vendorId} onChange={(e) => setVendorId(e.target.value)}>
            {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            <option value="">{t("+ تأمین‌کنندهٔ جدید", "+ New supplier")}</option>
          </select>
        </label>
        {newVendor && <>
          <label>{t("نام تأمین‌کننده", "Supplier name")}<input value={vendorName} onChange={(e) => setVendorName(e.target.value)} /></label>
          <label>{t("تلفن / واتساپ", "Phone / WhatsApp")}<input type="tel" value={vendorPhone} onChange={(e) => setVendorPhone(e.target.value)} /></label>
        </>}
        <label>{t("ارز", "Currency")}<select value={currency} onChange={(e) => setCurrency(e.target.value)}>{CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
        <label>{t("تحویل تا", "Needed by")}<input type="date" value={expectedAt} onChange={(e) => setExpectedAt(e.target.value)} /></label>
      </div>
      {lines.map((l, i) => (
        <div className="invoice-line crm-invoice-line" key={i}>
          <label>{t("از کالاها", "From products")}
            <select value={l.productId || ""} onChange={(e) => { const p = products.find((x) => x.id === e.target.value); update(i, p ? { productId: p.id, description: p.name, unitCost: p.costPrice || l.unitCost } : { productId: null }); }}>
              <option value="">{t("— بدون کالا (خدمت/مصرفی) —", "— No product (service/consumable) —")}</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name}{p.trackStock ? " ▣" : ""}</option>)}
            </select>
          </label>
          <label>{t("شرح", "Description")}<input value={l.description} onChange={(e) => update(i, { description: e.target.value })} /></label>
          <label>{t("تعداد", "Qty")}<input type="number" min={0} value={l.quantity} onChange={(e) => update(i, { quantity: Number(e.target.value) || 0 })} /></label>
          <label>{t("بهای واحد", "Unit cost")}<input type="number" min={0} value={l.unitCost} onChange={(e) => update(i, { unitCost: Number(e.target.value) || 0 })} /></label>
          {lines.length > 1 && <Button label={t("حذف", "Delete")} onClick={() => setLines((p) => p.filter((_, j) => j !== i))}><Icon name="Trash2" size={15} /></Button>}
        </div>
      ))}
      <Button onClick={() => setLines((p) => [...p, NEW_LINE])}><Icon name="Plus" size={16} />{t("ردیف جدید", "Add line")}</Button>
      <label>{t("یادداشت", "Notes")}<input value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
      <div className="invoice-total"><span>{t("جمع", "Total")}</span><strong><bdi>{fmt(total, currency)}</bdi></strong></div>
      <p className="fine-print">{t("کالاهای دارای ▣ موجودی انبار دارند و هنگام دریافت به انبار اضافه می‌شوند.", "Products marked ▣ are stocked and enter stock when received.")}</p>
      <div className="flex-wrap">
        <Button variant="primary" disabled={busy || !valid} onClick={() => save(true)}><Icon name="Send" size={15} />{t("ثبت و سفارش", "Save & mark ordered")}</Button>
        <Button disabled={busy || !valid} onClick={() => save(false)}>{t("ذخیرهٔ پیش‌نویس", "Save draft")}</Button>
        <Button onClick={onClose}>{t("انصراف", "Cancel")}</Button>
      </div>
    </section>
  );
}

function ReceivePo({ order, products, onClose, onDone }: { order: Order; products: Product[]; onClose: () => void; onDone: () => void }) {
  const { fa, t, fmt, api, act } = useT();
  const today = new Date().toISOString().slice(0, 10);
  const [receivedAt, setReceivedAt] = useState(today);
  const [dueDate, setDueDate] = useState("");
  const [account, setAccount] = useState("5420");
  const [busy, setBusy] = useState(false);
  const tracked = new Set(products.filter((p) => p.trackStock).map((p) => p.id));
  const stocked = order.items.filter((l) => l.productId && tracked.has(l.productId));
  const other = order.items.filter((l) => !(l.productId && tracked.has(l.productId)));

  async function save() {
    setBusy(true);
    const ok = await act(() => api(`/api/purchases/${encodeURIComponent(order.id)}/receive`, { receivedAt, dueDate: dueDate || undefined, expenseAccount: account }));
    setBusy(false);
    if (ok) { toast.success(t("دریافت ثبت شد؛ صورت‌حساب در هزینه‌ها است", "Received; the bill is in Expenses")); onDone(); }
  }

  return (
    <Modal title={`${t("دریافت کالا", "Receive goods")} — ${order.number}`} onClose={onClose}>
      <ul className="po-receive-list">
        {stocked.map((l, i) => <li key={"s" + i}><Icon name="Package" size={14} /> {l.description} × {l.quantity} <small>{t("→ به انبار", "→ into stock")}</small></li>)}
        {other.map((l, i) => <li key={"o" + i}><Icon name="Receipt" size={14} /> {l.description} × {l.quantity} <small>{t("→ هزینه", "→ expense")}</small></li>)}
      </ul>
      <div className="inv-editor-head">
        <label>{t("تاریخ دریافت", "Received on")}<input type="date" value={receivedAt} onChange={(e) => setReceivedAt(e.target.value)} /></label>
        <label>{t("سررسید پرداخت به تأمین‌کننده", "Pay supplier by")}<input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></label>
        {other.length > 0 && (
          <label>{t("ردیف‌های غیرانباری کجا ثبت شوند؟", "Book non-stock lines as")}
            <select value={account} onChange={(e) => setAccount(e.target.value)}>{OTHER_ACCOUNTS.map(([c, f, e]) => <option key={c} value={c}>{fa ? f : e}</option>)}</select>
          </label>
        )}
      </div>
      <p className="fine-print">{t(`صورت‌حساب ${fmt(order.total, order.currency)} برای ${order.vendor.name} در «هزینه‌ها» ثبت می‌شود. وقتی پولش را دادید آنجا «ثبت پرداخت» را بزنید. این کار قابل برگشت نیست.`, `A ${fmt(order.total, order.currency)} bill for ${order.vendor.name} is recorded in Expenses; press "Record payment" there once you pay. This cannot be undone.`)}</p>
      <div className="flex-wrap"><Button variant="primary" disabled={busy} onClick={save}><Icon name="Check" size={15} />{t("ثبت دریافت", "Confirm receipt")}</Button><Button onClick={onClose}>{t("انصراف", "Cancel")}</Button></div>
    </Modal>
  );
}

function NewVendor({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { t, api, act } = useT();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    const ok = await act(() => api("/api/accounting/vendors", { name, phone: phone || undefined, email: email || undefined }));
    setBusy(false);
    if (ok) onDone();
  }
  return (
    <Modal title={t("تأمین‌کنندهٔ جدید", "New supplier")} onClose={onClose}>
      <div className="inv-editor-head">
        <label>{t("نام", "Name")}<input value={name} onChange={(e) => setName(e.target.value)} autoFocus /></label>
        <label>{t("تلفن / واتساپ", "Phone / WhatsApp")}<input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
        <label>{t("ایمیل", "Email")}<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      </div>
      <div className="flex-wrap"><Button variant="primary" disabled={busy || !name.trim()} onClick={save}><Icon name="Check" size={15} />{t("ذخیره", "Save")}</Button><Button onClick={onClose}>{t("انصراف", "Cancel")}</Button></div>
    </Modal>
  );
}
