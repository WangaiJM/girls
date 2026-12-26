// One student's fee statement: totals, every charge and payment with a running balance,
// and what each term's invoice is made of. Used by the bursar's Student Fees page (which
// passes buttons for each invoice and payment) and by My Fees for students and parents.
// Printing: a school header and her details print at the top; the action buttons don't print.
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import type { FeeStatement, Invoice, Payment } from "../../api/types";
import Letterhead from "../Letterhead";
import { balanceText, formatDay, ksh, methodNames, residenceNames, todayInKenya } from "./feeOptions";

type Props = {
  statement: FeeStatement;
  showName?: boolean;
  invoiceActions?: (invoice: Invoice) => ReactNode;
  // Shown under an invoice's table, on the right (the bursar's "Email invoice").
  invoiceFooter?: (invoice: Invoice) => ReactNode;
  paymentActions?: (payment: Payment) => ReactNode;
};

const StudentStatement = ({ statement, showName = true, invoiceActions, invoiceFooter, paymentActions }: Props) => {
  const { student, totals, lines, invoices, payments } = statement;

  return (
    <div className="fee-statement">
      <Letterhead title="Fee Statement" note={`Printed ${formatDay(todayInKenya())}`} printOnly />
      {/* Her details always print, even where the page doesn't show them (My Fees for a student). */}
      {showName || (
        <p className="print-only">
          <strong>{student.name}</strong> · {student.admissionNo} · {student.className ?? `Grade ${student.grade}`}
        </p>
      )}
      {showName && (
        <p className="portal-muted">
          <strong>{student.name}</strong> · {student.admissionNo} · {student.className ?? `Grade ${student.grade}`} ·{" "}
          {residenceNames[student.residence]}
          {student.bursaryPercent > 0 && ` · ${student.bursaryPercent}% bursary`}
        </p>
      )}

      <div className="fee-summary">
        <div className="dash-tile dash-tile--lavender">
          <span className="dash-tile__label">Total billed</span>
          <strong className="dash-tile__value">{ksh(totals.invoiced)}</strong>
        </div>
        <div className="dash-tile dash-tile--blue">
          <span className="dash-tile__label">Total paid</span>
          <strong className="dash-tile__value">{ksh(totals.paid)}</strong>
        </div>
        <div className={`dash-tile ${totals.balance > 0 ? "dash-tile--pink" : "dash-tile--peach"}`}>
          <span className="dash-tile__label">Balance</span>
          <strong className="dash-tile__value">{balanceText(totals.balance)}</strong>
        </div>
      </div>

      <section className="portal-card">
        <h3>Statement</h3>
        {lines.length === 0 ? (
          <p className="portal-muted">No fees billed or paid yet.</p>
        ) : (
          <div className="portal-table-wrap">
            <table className="portal-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Details</th>
                  <th className="money">Charged</th>
                  <th className="money">Paid</th>
                  <th className="money">Balance</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((line, index) => (
                  <tr key={index}>
                    <td>{formatDay(line.date)}</td>
                    <td>{line.description}</td>
                    <td className="money">{line.charge ? ksh(line.charge) : ""}</td>
                    <td className="money">{line.payment ? ksh(line.payment) : ""}</td>
                    <td className="money">{line.balance < 0 ? `${ksh(-line.balance)} credit` : ksh(line.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {invoices.length > 0 && (
        <section className="portal-card">
          <h3>Invoices</h3>
          {[...invoices].reverse().map((invoice) => (
            <div key={invoice.id} className="fee-invoice">
              <div className="fee-invoice__head">
                <strong>
                  Term {invoice.term} {invoice.year}
                </strong>
                <span className="portal-muted">
                  Grade {invoice.grade} · {residenceNames[invoice.residence]} · billed {formatDay(invoice.date)}
                </span>
                {invoiceActions && <span className="fee-invoice__actions no-print">{invoiceActions(invoice)}</span>}
              </div>
              <table className="portal-table fee-invoice__items">
                <tbody>
                  {invoice.items.map((item, index) => (
                    <tr key={index}>
                      <td>{item.name}</td>
                      <td className="money">{ksh(item.amount)}</td>
                    </tr>
                  ))}
                  {invoice.bursaryAmount > 0 && (
                    <tr>
                      <td>Bursary ({invoice.bursaryPercent}%)</td>
                      <td className="money">−{ksh(invoice.bursaryAmount)}</td>
                    </tr>
                  )}
                  <tr className="fee-invoice__total">
                    <td>Total for the term</td>
                    <td className="money">{ksh(invoice.total)}</td>
                  </tr>
                </tbody>
              </table>
              {invoice.note && <p className="portal-muted">{invoice.note}</p>}
              {invoiceFooter && <div className="fee-invoice__foot no-print">{invoiceFooter(invoice)}</div>}
            </div>
          ))}
        </section>
      )}

      {payments.length > 0 && (
        <section className="portal-card">
          <h3>Payments</h3>
          <div className="portal-table-wrap">
            <table className="portal-table">
              <thead>
                <tr>
                  <th>Receipt</th>
                  <th>Date</th>
                  <th>Paid by</th>
                  <th className="money">Amount</th>
                  {paymentActions && <th>Recorded by</th>}
                  {paymentActions && <th className="no-print"></th>}
                </tr>
              </thead>
              <tbody>
                {[...payments].reverse().map((p) => (
                  <tr key={p.id} className={p.isVoid ? "is-void" : undefined}>
                    <td>
                      <Link to={`/portal/fees/receipts/${p.id}`} title="Open the receipt to print it">{p.receiptNo}</Link>
                      {p.isVoid && (
                        <small className="fee-void-note">
                          Voided{p.voidedByName && ` by ${p.voidedByName}`}: {p.voidReason}
                        </small>
                      )}
                    </td>
                    <td>{formatDay(p.date)}</td>
                    <td>
                      {methodNames[p.method]}
                      {p.reference && ` ${p.reference}`}
                      {p.note && <small className="portal-muted"> · {p.note}</small>}
                    </td>
                    <td className="money">{ksh(p.amount)}</td>
                    {paymentActions && <td>{p.recordedByName}</td>}
                    {paymentActions && <td className="portal-table__actions no-print">{paymentActions(p)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};

export default StudentStatement;
