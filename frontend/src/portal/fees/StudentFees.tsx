// The bursar's page for one student: her statement, and the forms to record a payment,
// set her bursary, bill her for a term, and edit, delete or void what was entered by mistake.
import { useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../../api/client";
import type { BillingResult, FeeStatement, Invoice, Payment, PaymentMethod, Student } from "../../api/types";
import FeeItemsEditor from "./FeeItemsEditor";
import { itemsFromRows, rowsFromItems, type ItemRow } from "./feeItems";
import { formatTime, formatWhen, ksh, methodNames, terms, todayInKenya } from "./feeOptions";
import PrintButton from "../PrintButton";
import MpesaPayForm from "./MpesaPayForm";
import StudentStatement from "./StudentStatement";

const emptyPayment = { amount: "", method: "mpesa" as PaymentMethod, reference: "", date: todayInKenya(), note: "" };

const StudentFees = () => {
  const { id = "" } = useParams();
  const [statement, setStatement] = useState<FeeStatement | null>(null);
  const [version, setVersion] = useState(0); // bump to reload the statement
  const [parentPhones, setParentPhones] = useState<string[] | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [payment, setPayment] = useState(emptyPayment);
  const [emailParents, setEmailParents] = useState(true);
  const [saving, setSaving] = useState(false);

  const [bursary, setBursary] = useState("");
  const [billYear, setBillYear] = useState(String(new Date().getFullYear()));
  const [billTerm, setBillTerm] = useState("1");

  // The invoice being edited, with its items as editable rows.
  const [sendingInvoice, setSendingInvoice] = useState(""); // the invoice being emailed
  const [editing, setEditing] = useState<{ invoice: Invoice; rows: ItemRow[]; bursary: string; note: string } | null>(null);

  useEffect(() => {
    api<FeeStatement>(`/fees/students/${id}/statement`)
      .then((data) => {
        setStatement(data);
        setBursary(String(data.student.bursaryPercent));
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load her fees."));
  }, [id, version]);

  // Her parents' phone numbers, suggested for the M-Pesa prompt.
  useEffect(() => {
    api<{ student: Student }>(`/students/${id}`)
      .then((data) => setParentPhones(data.student.parents.map((p) => p.phone).filter((p): p is string => Boolean(p))))
      .catch(() => setParentPhones([]));
  }, [id]);

  // Runs an action, shows its message or error, then reloads the statement.
  const run = async (action: () => Promise<{ message?: string } | unknown>, doneMessage = "") => {
    setError("");
    setMessage("");
    try {
      const result = (await action()) as { message?: string } | undefined;
      setMessage(result?.message ?? doneMessage);
      setVersion((v) => v + 1);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      return false;
    }
  };

  if (!statement) {
    return (
      <div>
        <p><Link to="/portal/fees">← Fee balances</Link></p>
        {error ? <p className="portal-error" role="alert">{error}</p> : <p className="portal-muted">Loading…</p>}
      </div>
    );
  }
  const { student } = statement;

  const recordPayment = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    const ok = await run(() =>
      api("/fees/payments", {
        method: "POST",
        body: {
          studentId: student.id,
          amount: Number(payment.amount),
          method: payment.method,
          reference: payment.reference.trim() || undefined,
          date: payment.date,
          note: payment.note.trim() || undefined,
          emailParents,
        },
      }),
    );
    setSaving(false);
    if (ok) setPayment({ ...emptyPayment, date: payment.date });
  };

  const saveBursary = (event: FormEvent) => {
    event.preventDefault();
    run(() => api(`/fees/students/${student.id}/bursary`, { method: "PATCH", body: { bursaryPercent: Number(bursary) } }));
  };

  const billTermNow = (event: FormEvent) => {
    event.preventDefault();
    run(async () => {
      const result = await api<BillingResult>("/fees/invoices/generate", {
        method: "POST",
        body: { year: Number(billYear), term: Number(billTerm), studentId: student.id, dryRun: false },
      });
      const row = result.rows[0];
      if (row?.action === "create") return {
          message:
            `Billed ${ksh(row.total ?? 0)} for Term ${billTerm} ${billYear}.` +
            (result.summary.emailed > 0 ? " The invoice was emailed to her parents." : " No parent with an email address to send the invoice to."),
        };
      throw new Error(row?.message ?? "She could not be billed.");
    });
  };

  const saveInvoice = async (event: FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    const { items, error: itemsError } = itemsFromRows(editing.rows);
    if (itemsError) {
      setError(itemsError);
      return;
    }
    const ok = await run(
      () =>
        api(`/fees/invoices/${editing.invoice.id}`, {
          method: "PATCH",
          body: { items, bursaryPercent: Number(editing.bursary) || 0, note: editing.note },
        }),
      `Term ${editing.invoice.term} ${editing.invoice.year} invoice saved.`,
    );
    if (ok) setEditing(null);
  };

  const deleteInvoice = (invoice: Invoice) => {
    if (!window.confirm(`Delete the Term ${invoice.term} ${invoice.year} invoice of ${ksh(invoice.total)}?`)) return;
    run(() => api(`/fees/invoices/${invoice.id}`, { method: "DELETE" }));
  };

  const emailInvoice = (invoice: Invoice) => {
    if (!window.confirm(`Email the Term ${invoice.term} ${invoice.year} invoice to her parents?`)) return;
    setSendingInvoice(invoice.id);
    run(() => api(`/fees/invoices/${invoice.id}/email`, { method: "POST" })).finally(() => setSendingInvoice(""));
  };

  const voidPayment = (p: Payment) => {
    const reason = window.prompt(`Void receipt ${p.receiptNo} (${ksh(p.amount)})? Say why, e.g. "Entered twice".`);
    if (!reason?.trim()) return;
    run(() => api(`/fees/payments/${p.id}/void`, { method: "POST", body: { reason } }));
  };

  return (
    <div>
      {/* Only the statement prints: the forms and buttons above it are marked no-print. */}
      <p className="no-print"><Link to="/portal/fees">← Fee balances</Link></p>
      <div className="portal-heading no-print">
        <h2>{student.name}: fees</h2>
        <div className="portal-heading__side">
          <PrintButton label="Print statement" />
          <Link to={`/portal/students/${student.id}`} className="portal-button portal-button--light">Student record</Link>
        </div>
      </div>

      {error && <p className="portal-error no-print" role="alert">{error}</p>}
      {message && <p className="portal-success no-print">{message}</p>}

      <form className="portal-card portal-form portal-form--grid no-print" onSubmit={recordPayment}>
        <h3>Record a payment</h3>
        <label className="portal-field">
          Amount (Ksh)
          <input
            type="number"
            min={1}
            step={1}
            value={payment.amount}
            onChange={(e) => setPayment({ ...payment, amount: e.target.value })}
            required
          />
        </label>
        <label className="portal-field">
          Paid by
          <select value={payment.method} onChange={(e) => setPayment({ ...payment, method: e.target.value as PaymentMethod })}>
            {Object.entries(methodNames).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label className="portal-field">
          {payment.method === "mpesa" ? "M-Pesa code" : "Reference (slip or cheque no., optional)"}
          <input
            value={payment.reference}
            onChange={(e) => setPayment({ ...payment, reference: e.target.value })}
            required={payment.method === "mpesa"}
            placeholder={payment.method === "mpesa" ? "e.g. QGH7XK2LMN" : ""}
          />
        </label>
        <label className="portal-field">
          Date paid
          <input
            type="date"
            max={todayInKenya()}
            value={payment.date}
            onChange={(e) => setPayment({ ...payment, date: e.target.value })}
            required
          />
        </label>
        <label className="portal-field portal-form__note">
          Note (optional)
          <input value={payment.note} onChange={(e) => setPayment({ ...payment, note: e.target.value })} />
        </label>
        <label className="portal-field portal-field--inline">
          <input type="checkbox" checked={emailParents} onChange={(e) => setEmailParents(e.target.checked)} />
          Email the receipt to her parents
        </label>
        <div className="portal-form__actions">
          <button className="portal-button" type="submit" disabled={saving}>
            {saving ? "Saving…" : "Record payment"}
          </button>
        </div>
      </form>

      {parentPhones && (
        <div className="no-print">
        <MpesaPayForm
          studentId={student.id}
          admissionNo={student.admissionNo}
          defaultAmount={statement.totals.balance}
          phones={parentPhones}
          forBursar
          onPaid={() => setVersion((v) => v + 1)}
        />
        </div>
      )}

      <section className="portal-card no-print">
        <form className="portal-toolbar fee-inline-form" onSubmit={billTermNow}>
          <strong>Bill her for a term</strong>
          <select value={billTerm} onChange={(e) => setBillTerm(e.target.value)} aria-label="Term">
            {terms.map((t) => (
              <option key={t} value={t}>Term {t}</option>
            ))}
          </select>
          <input
            type="number"
            aria-label="Year"
            className="fee-year-input"
            value={billYear}
            onChange={(e) => setBillYear(e.target.value)}
          />
          <button className="portal-button portal-button--light" type="submit">Bill</button>
        </form>

        <form className="portal-toolbar fee-inline-form" onSubmit={saveBursary}>
          <strong>Bursary</strong>
          <input
            type="number"
            min={0}
            max={100}
            step="any"
            aria-label="Bursary percent"
            className="fee-year-input"
            value={bursary}
            onChange={(e) => setBursary(e.target.value)}
          />
          <span>% off each new invoice</span>
          <button className="portal-button portal-button--light" type="submit">Save</button>
        </form>
      </section>

      {editing && (
        <form className="portal-card portal-form no-print" onSubmit={saveInvoice}>
          <h3>Edit the Term {editing.invoice.term} {editing.invoice.year} invoice</h3>
          <FeeItemsEditor rows={editing.rows} onChange={(rows) => setEditing({ ...editing, rows })} />
          <label className="portal-field">
            Bursary (%)
            <input
              type="number"
              min={0}
              max={100}
              step="any"
              value={editing.bursary}
              onChange={(e) => setEditing({ ...editing, bursary: e.target.value })}
            />
          </label>
          <label className="portal-field">
            Note (optional, shown to parents)
            <input value={editing.note} onChange={(e) => setEditing({ ...editing, note: e.target.value })} />
          </label>
          <div className="portal-form__actions">
            <button className="portal-button" type="submit">Save invoice</button>
            <button className="portal-button portal-button--light" type="button" onClick={() => setEditing(null)}>
              Cancel
            </button>
          </div>
        </form>
      )}

      <StudentStatement
        statement={statement}
        invoiceActions={(invoice) => (
          <>
            <button
              type="button"
              className="link-button"
              onClick={() =>
                setEditing({
                  invoice,
                  rows: rowsFromItems(invoice.items),
                  bursary: String(invoice.bursaryPercent),
                  note: invoice.note ?? "",
                })
              }
            >
              Edit
            </button>
            <button type="button" className="link-button" onClick={() => deleteInvoice(invoice)}>
              Delete
            </button>
          </>
        )}
        invoiceFooter={(invoice) => (
          <>
            {invoice.emailedAt && (
              <span className="portal-muted">
                Emailed to parents {formatWhen(invoice.emailedAt)}
                {invoice.canEmailAt && ` · can be sent again after ${formatTime(invoice.canEmailAt)}`}
              </span>
            )}
            <button
              type="button"
              className="portal-button"
              onClick={() => emailInvoice(invoice)}
              disabled={Boolean(invoice.canEmailAt) || sendingInvoice === invoice.id}
            >
              {sendingInvoice === invoice.id ? "Sending…" : "Email invoice"}
            </button>
          </>
        )}
        paymentActions={(p) =>
          !p.isVoid && (
            <button type="button" className="link-button" onClick={() => voidPayment(p)}>
              Void
            </button>
          )
        }
      />
    </div>
  );
};

export default StudentFees;
