"use client";
import { useState, type FormEvent } from "react";
import { Banknote, CreditCard, Landmark, QrCode, X } from "lucide-react";
import { api, Feedback, LoadingSkeleton, useModalGuard, useResource } from "../../ui";
import { money } from "@/lib/domain";
import type { PaymentOption } from "../admin/payment-method-settings";
import type { Session } from "./reception-types";
import type { Settlement } from "./receipt";
import "./pos.css";

type Row = { paymentMethodId: string; amount: string | null; reference: string };
const icons: Record<string, typeof Banknote> = { CASH: Banknote, CARD: CreditCard, TRANSFER: Landmark, QPAY: QrCode };

/**
 * The payment part of a checkout. The amount follows the balance until the
 * cashier edits it. `prepare` creates/finalizes the invoice first and returns
 * its id, so services and payment are saved by one button.
 */
export function CheckoutForm({
  balance,
  prepare,
  disabled = false,
  onSaved,
  onBusyChange,
}: {
  balance: number;
  prepare: () => Promise<string>;
  disabled?: boolean;
  onSaved: (payments: Settlement[]) => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const [key] = useState(() => crypto.randomUUID());
  const methods = useResource<{ items: PaymentOption[] }>("/api/payment-methods");
  const session = useResource<{ items: Session[] }>("/api/reception/cash-sessions");
  const [rows, setRows] = useState<Row[]>([{ paymentMethodId: "", amount: null, reference: "" }]);
  const [checked, setChecked] = useState(false);
  const [openingCash, setOpeningCash] = useState("");
  const [busy, setBusy] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [error, setError] = useState("");
  useModalGuard(busy);

  if (methods.error || session.error)
    return (
      <Feedback
        retry={() => {
          methods.retry();
          session.retry();
        }}
      >
        {methods.error || session.error}
      </Feedback>
    );
  if (!methods.data || !session.data) return <LoadingSkeleton />;

  const options = methods.data.items;
  const fixed = rows.reduce((sum, r) => sum + (r.amount === null ? 0 : Number(r.amount) || 0), 0);
  // One row may be open («the rest»): it always covers what is left.
  const lines = rows.map((r) => ({
    ...r,
    paymentMethodId: r.paymentMethodId || options[0]?.id || "",
    amount: r.amount === null ? Math.max(0, balance - fixed) : Number(r.amount),
  }));
  const total = lines.reduce((sum, r) => sum + (r.amount || 0), 0);
  const optionOf = (id: string) => options.find((m) => m.id === id);
  const external = lines.some((r) => optionOf(r.paymentMethodId)?.kind !== "CASH");
  const shiftOpen = session.data.items.some((s) => !s.closedAt);
  const problem = !options.length
    ? "Идэвхтэй төлбөрийн хэлбэр алга. Админд хандана уу."
    : lines.some((r) => !Number.isInteger(r.amount) || r.amount <= 0)
      ? "Төлөх дүнгээ оруулна уу."
      : total > balance
        ? "Төлөх дүн үлдэгдлээс их байна."
        : lines.some((r) => optionOf(r.paymentMethodId)?.referenceRequired && r.reference.trim().length < 3)
          ? "Гүйлгээний дугаараа оруулна уу."
          : external && !checked
            ? "Гүйлгээ орсныг шалгаад тэмдэглэнэ үү."
            : "";
  const update = (index: number, value: Partial<Row>) => {
    setChecked(false);
    setError("");
    setRows(rows.map((r, n) => (n === index ? { ...r, ...value } : r)));
  };
  const working = (value: boolean) => {
    setBusy(value);
    onBusyChange?.(value);
  };

  async function openShift() {
    working(true);
    setError("");
    try {
      await api("/api/reception/cash-open", "POST", { openingCash: Number(openingCash) || 0 });
      session.retry();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      working(false);
    }
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || completed || disabled) return;
    if (problem) return setError(problem);
    working(true);
    setError("");
    try {
      const invoiceId = await prepare();
      const payments = await api<Settlement[]>("/api/reception/collect", "POST", {
        invoiceId,
        idempotencyKey: key,
        amount: total,
        allocations: lines,
      });
      setCompleted(true);
      onSaved(payments);
    } catch (err) {
      setError((err as Error).message);
      methods.retry();
      session.retry();
    } finally {
      working(false);
    }
  }

  if (!shiftOpen)
    return (
      <section className="co-shift" aria-label="Кассын ээлж нээх">
        <strong>Кассын ээлж хаалттай байна</strong>
        <p>Төлбөр авахын өмнө кассанд байгаа бэлэн мөнгөө оруулаад ээлжээ нээнэ.</p>
        {error && <Feedback>{error}</Feedback>}
        <div>
          <label>
            Эхлэх бэлэн мөнгө (₮)
            <input
              type="number"
              inputMode="numeric"
              min={0}
              placeholder="0"
              value={openingCash}
              onChange={(e) => setOpeningCash(e.target.value)}
            />
          </label>
          <button type="button" className="erp-primary" disabled={busy} onClick={openShift}>
            {busy ? "Нээж байна…" : "Ээлж нээх"}
          </button>
        </div>
      </section>
    );

  return (
    <form className="co-pay" onSubmit={submit} noValidate>
      <fieldset disabled={busy || completed || disabled}>
        <legend>Төлбөрийн хэлбэр</legend>
        {lines.map((row, index) => {
          const option = optionOf(row.paymentMethodId);
          return (
            <div className="co-split" key={index}>
              <div className="co-methods" role="radiogroup" aria-label={rows.length > 1 ? `Төлбөрийн хэлбэр ${index + 1}` : "Төлбөрийн хэлбэр"}>
                {options.map((m) => {
                  const Icon = icons[m.kind] || CreditCard;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      role="radio"
                      aria-checked={m.id === row.paymentMethodId}
                      onClick={() => update(index, { paymentMethodId: m.id, reference: "" })}
                    >
                      <Icon size={18} aria-hidden="true" /> {m.name}
                    </button>
                  );
                })}
              </div>
              {option?.description && <p className="co-hint">{option.description}</p>}
              <div className="co-split-fields">
                <label>
                  {rows.length > 1 ? `Дүн ${index + 1}` : "Авах дүн"}
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    step={1}
                    value={rows[index].amount === null ? String(row.amount) : rows[index].amount!}
                    onChange={(e) => update(index, { amount: e.target.value })}
                  />
                </label>
                {option && (option.kind !== "CASH" || option.referenceRequired) && (
                  <label>
                    Гүйлгээний дугаар{option.referenceRequired ? " *" : ""}
                    <input
                      type="text"
                      maxLength={200}
                      value={row.reference}
                      placeholder={option.referenceRequired ? "" : "Заавал биш"}
                      onChange={(e) => update(index, { reference: e.target.value })}
                    />
                  </label>
                )}
                {rows.length > 1 && (
                  <button
                    type="button"
                    className="co-icon"
                    aria-label={`${index + 1}-р хэлбэрийг хасах`}
                    onClick={() => {
                      const rest = rows.filter((_, n) => n !== index);
                      setRows(rest.length === 1 ? [{ ...rest[0], amount: null }] : rest);
                      setChecked(false);
                    }}
                  >
                    <X size={18} />
                  </button>
                )}
              </div>
            </div>
          );
        })}
        <button
          type="button"
          className="co-link"
          disabled={rows.length >= 12 || !options.length}
          onClick={() => {
            const next = options.find((o) => !lines.some((l) => l.paymentMethodId === o.id)) || options[0];
            setRows([
              ...lines.map((l, n) => ({ ...rows[n], paymentMethodId: l.paymentMethodId, amount: rows.length === 1 && rows[0].amount === null ? "" : rows[n].amount ?? String(l.amount) })),
              { paymentMethodId: next.id, amount: null, reference: "" },
            ]);
            setChecked(false);
          }}
        >
          + Хоёр хэлбэрээр хувааж төлөх
        </button>
      </fieldset>
      {external && (
        <label className="co-check">
          <input type="checkbox" checked={checked} disabled={busy || completed} onChange={(e) => setChecked(e.target.checked)} />
          Мөнгө данс, терминал дээр орсныг шалгасан
        </label>
      )}
      <div className="co-submit">
        {total < balance && total > 0 && <p className="co-hint">Үлдэгдэл {money(balance - total)} авлагад үлдэнэ.</p>}
        {error && <Feedback>{error}</Feedback>}
        <button className="erp-primary" disabled={busy || completed || disabled}>
          {busy ? "Бүртгэж байна…" : `${money(total)} авсан, бүртгэх`}
        </button>
      </div>
    </form>
  );
}
