// One payment as a printable receipt. The bursar opens it from the statement or Payments
// Received (voided receipts too, stamped VOID); students and parents from My Fees.
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../../api/client";
import type { FeeReceipt } from "../../api/types";
import PrintButton from "../PrintButton";
import { balanceText, formatDay, ksh, methodNames } from "./feeOptions";

const Receipt = () => {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState<FeeReceipt | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<FeeReceipt>(`/fees/payments/${id}/receipt`)
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the receipt."));
  }, [id]);

  if (error) return <p className="portal-error" role="alert">{error}</p>;
  if (!data) return <p className="portal-muted">Loading receipt…</p>;
  const { payment, student } = data;

  return (
    <div>
      <div className="portal-heading no-print">
        <button type="button" className="link-button" onClick={() => navigate(-1)}>← Back</button>
        <PrintButton label="Print receipt" />
      </div>

      <section className={`portal-card receipt${payment.isVoid ? " is-void" : ""}`}>
        <header className="print-head">
          <strong>Petal Girls School</strong>
          <span>Fee Receipt</span>
        </header>
        {payment.isVoid && <p className="receipt__void">VOID</p>}

        <dl className="details-list receipt__details">
          <dt>Receipt number</dt>
          <dd><strong>{payment.receiptNo}</strong></dd>
          <dt>Date paid</dt>
          <dd>{formatDay(payment.date)}</dd>
          <dt>Student</dt>
          <dd>{student.name} ({student.admissionNo})</dd>
          <dt>Class</dt>
          <dd>{student.className}</dd>
          <dt>Paid by</dt>
          <dd>
            {methodNames[payment.method]}
            {payment.reference && ` · ${payment.reference}`}
          </dd>
          {payment.note && (
            <>
              <dt>Note</dt>
              <dd>{payment.note}</dd>
            </>
          )}
          {payment.recordedByName && (
            <>
              <dt>Received by</dt>
              <dd>{payment.recordedByName}</dd>
            </>
          )}
        </dl>

        <p className="receipt__amount">
          Amount received <strong>{ksh(payment.amount)}</strong>
        </p>
        {data.balanceAfter !== undefined && (
          <p className="receipt__balance">Fee balance after this payment: {balanceText(data.balanceAfter)}</p>
        )}
        {payment.isVoid && (
          <p className="receipt__balance">
            Voided by {payment.voidedByName}: {payment.voidReason?.replace(/\.$/, "")}. This payment does not count
            towards her fees.
          </p>
        )}
        <p className="portal-muted receipt__foot">Printed {formatDay(new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Nairobi" }))} from the school portal.</p>
      </section>
    </div>
  );
};

export default Receipt;
