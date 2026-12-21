// "Pay with M-Pesa": sends the PIN prompt (STK Push) to a phone, then waits for M-Pesa's answer.
// Used by parents and students on My Fees, and by the bursar on a student's fee page.
// Shows nothing while M-Pesa is switched off.
import { useEffect, useState, type FormEvent } from "react";
import { api } from "../../api/client";
import type { MpesaPrompt, MpesaStatus } from "../../api/types";
import { ksh } from "./feeOptions";

type Props = {
  studentId: string;
  admissionNo: string;
  defaultAmount: number; // what she owes; 0 leaves the amount empty
  phones: string[]; // numbers to suggest (the parent's own, or her parents')
  forBursar?: boolean;
  onPaid: () => void; // e.g. reload the statement
};

// How long to keep waiting for the parent to answer before saying so.
const WAIT_MS = 150_000;

const MpesaPayForm = ({ studentId, admissionNo, defaultAmount, phones, forBursar = false, onPaid }: Props) => {
  const [status, setStatus] = useState<MpesaStatus | null>(null);
  const [phone, setPhone] = useState(phones[0] ?? "");
  const [amount, setAmount] = useState(defaultAmount > 0 ? String(defaultAmount) : "");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [prompt, setPrompt] = useState<MpesaPrompt | null>(null);
  const [gaveUp, setGaveUp] = useState(false);

  useEffect(() => {
    api<MpesaStatus>("/mpesa/status").then(setStatus).catch(() => setStatus(null));
  }, []);

  // While the prompt is on the phone, ask the server every 3 seconds how it went.
  const promptId = prompt?.id;
  const waiting = prompt?.status === "pending";
  useEffect(() => {
    if (!promptId || !waiting) return;
    const startedAt = Date.now();
    let stopped = false;
    const timer = window.setInterval(() => {
      if (Date.now() - startedAt > WAIT_MS) {
        window.clearInterval(timer);
        setGaveUp(true);
        return;
      }
      api<{ prompt: MpesaPrompt }>(`/mpesa/prompts/${promptId}`)
        .then((data) => {
          if (stopped) return;
          setPrompt(data.prompt);
          if (data.prompt.status === "paid") onPaid();
        })
        .catch(() => {}); // a missed check is fine; the next one follows
    }, 3000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
    // onPaid is left out on purpose: a new function each render would restart the waiting.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promptId, waiting]);

  if (!status || status.mode === "off") return null;

  const send = async (event: FormEvent) => {
    event.preventDefault();
    setSending(true);
    setError("");
    setGaveUp(false);
    try {
      const data = await api<{ prompt: MpesaPrompt }>("/mpesa/prompts", {
        method: "POST",
        body: { studentId, phone, amount: Number(amount) },
      });
      setPrompt(data.prompt);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The prompt could not be sent.");
    } finally {
      setSending(false);
    }
  };

  const startAgain = () => {
    setPrompt(null);
    setGaveUp(false);
  };

  return (
    <section className="portal-card mpesa-pay">
      <h3>{forBursar ? "Send an M-Pesa prompt" : "Pay with M-Pesa"}</h3>
      {status.mode === "simulate" && (
        <p className="mpesa-test-note">
          Test mode: no real money moves. A prompt is "paid" after a few seconds
          {status.testCancelPhone ? `; send one to ${status.testCancelPhone} to see a cancelled prompt` : ""}.
        </p>
      )}
      {status.mode === "sandbox" && <p className="mpesa-test-note">Safaricom sandbox: no real money moves.</p>}

      {!prompt ? (
        <form className="portal-form portal-form--grid" onSubmit={send}>
          <label className="portal-field">
            {forBursar ? "Parent's M-Pesa phone number" : "M-Pesa phone number"}
            <input
              type="tel"
              list={`mpesa-phones-${studentId}`}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g. 0712 345 678"
              required
            />
            <datalist id={`mpesa-phones-${studentId}`}>
              {phones.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </label>
          <label className="portal-field">
            Amount (Ksh)
            <input type="number" min={1} max={250000} step={1} value={amount} onChange={(e) => setAmount(e.target.value)} required />
          </label>
          {error && <p className="portal-error portal-form__note" role="alert">{error}</p>}
          <div className="portal-form__actions">
            <button className="portal-button" type="submit" disabled={sending}>
              {sending ? "Sending…" : "Send prompt to phone"}
            </button>
          </div>
        </form>
      ) : prompt.status === "pending" ? (
        <div className="mpesa-pay__state" role="status">
          {gaveUp ? (
            <>
              <p>
                No answer from M-Pesa yet. If the payment went through, it will show on the statement once M-Pesa
                confirms it.
              </p>
              <button type="button" className="portal-button portal-button--light" onClick={startAgain}>
                Send another prompt
              </button>
            </>
          ) : (
            <p>
              <span className="mpesa-pay__spinner" aria-hidden="true" />
              Prompt sent to <strong>{prompt.phone}</strong> for <strong>{ksh(prompt.amount)}</strong>.{" "}
              {forBursar ? "Ask the parent to enter their M-Pesa PIN." : "Enter your M-Pesa PIN on the phone."} Waiting for
              M-Pesa…
            </p>
          )}
        </div>
      ) : (
        <div className="mpesa-pay__state" role="status">
          {prompt.status === "paid" ? (
            <p className="portal-success">
              Paid {ksh(prompt.amount)}. Receipt {prompt.receiptNo ?? "to follow"}
              {prompt.mpesaCode ? ` (M-Pesa ${prompt.mpesaCode})` : ""}. Thank you.
            </p>
          ) : prompt.status === "cancelled" ? (
            <p className="portal-error">The prompt was cancelled on the phone. Nothing was paid.</p>
          ) : (
            <p className="portal-error">Not paid: {(prompt.resultDesc || "M-Pesa did not complete the payment").replace(/\.$/, "")}.</p>
          )}
          <button type="button" className="portal-button portal-button--light" onClick={startAgain}>
            {prompt.status === "paid" ? "Make another payment" : "Try again"}
          </button>
        </div>
      )}

      {!forBursar && status.paybill && (
        <p className="portal-muted mpesa-pay__paybill">
          Or pay from the M-Pesa menu: Lipa na M-Pesa → Paybill, business number <strong>{status.paybill}</strong>,
          account number <strong>{admissionNo}</strong>. It is recorded automatically.
        </p>
      )}
    </section>
  );
};

export default MpesaPayForm;
