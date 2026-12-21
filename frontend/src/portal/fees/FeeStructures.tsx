// Fee structures: what each grade pays per term, for day scholars and boarders.
// Invoices copy these items when students are billed, so changing a structure later
// doesn't change invoices already made.
import { useEffect, useState } from "react";
import { api } from "../../api/client";
import type { FeeStructure, Residence } from "../../api/types";
import { grades } from "../students/studentOptions";
import FeeItemsEditor from "./FeeItemsEditor";
import { itemsFromRows, rowsFromItems, type ItemRow } from "./feeItems";
import { ksh, residenceNames, terms } from "./feeOptions";

const residences: Residence[] = ["day", "boarding"];
const keyOf = (term: number, grade: number, residence: string) => `${term}|${grade}|${residence}`;

const FeeStructures = () => {
  const [year, setYear] = useState(new Date().getFullYear());
  const [term, setTerm] = useState(1);
  const [structures, setStructures] = useState<FeeStructure[]>([]);
  // The items being edited on each card, by term|grade|residence.
  const [drafts, setDrafts] = useState<Record<string, ItemRow[]>>({});
  const [version, setVersion] = useState(0); // bump to reload
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    api<{ structures: FeeStructure[] }>(`/fees/structures?year=${year}`)
      .then((data) => {
        setStructures(data.structures);
        setDrafts(Object.fromEntries(data.structures.map((s) => [keyOf(s.term, s.grade, s.residence), rowsFromItems(s.items)])));
        setError("");
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load fee structures."))
      .finally(() => setLoading(false));
  }, [year, version]);

  const find = (grade: number, residence: string) =>
    structures.find((s) => s.term === term && s.grade === grade && s.residence === residence);

  const save = async (grade: number, residence: Residence) => {
    setError("");
    setMessage("");
    const { items, error: itemsError } = itemsFromRows(drafts[keyOf(term, grade, residence)] ?? []);
    if (itemsError) {
      setError(itemsError);
      return;
    }
    try {
      await api("/fees/structures", { method: "PUT", body: { year, term, grade, residence, items } });
      setMessage(`Grade ${grade} ${residenceNames[residence].toLowerCase()} fees for Term ${term} ${year} saved.`);
      setVersion((v) => v + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    }
  };

  const remove = async (structure: FeeStructure) => {
    if (!window.confirm(`Remove the Grade ${structure.grade} ${residenceNames[structure.residence].toLowerCase()} fees for Term ${term} ${year}?`)) return;
    setError("");
    try {
      const data = await api<{ message: string }>(`/fees/structures/${structure.id}`, { method: "DELETE" });
      setMessage(data.message);
      setVersion((v) => v + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove.");
    }
  };

  const copyLastYear = async () => {
    setError("");
    try {
      const data = await api<{ message: string }>("/fees/structures/copy", {
        method: "POST",
        body: { fromYear: year - 1, toYear: year },
      });
      setMessage(`${data.message} Check the amounts before billing.`);
      setVersion((v) => v + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not copy.");
    }
  };

  return (
    <div>
      <div className="portal-heading">
        <h2>Fee Structures</h2>
      </div>
      <p className="portal-muted">
        What each grade pays per term. Students are billed from these on the Bill Students page; a student's bursary is
        taken off her invoice.
      </p>

      <div className="portal-toolbar">
        <select value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="Year">
          {[year - 1, year, year + 1].map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
        <div className="dash-tabs dash-tabs--pills" role="tablist" aria-label="Term">
          {terms.map((t) => (
            <button key={t} type="button" role="tab" aria-selected={t === term} className={t === term ? "is-active" : ""} onClick={() => setTerm(t)}>
              Term {t}
            </button>
          ))}
        </div>
        {!loading && structures.length === 0 && (
          <button type="button" className="portal-button portal-button--light" onClick={copyLastYear}>
            Copy {year - 1}'s fees
          </button>
        )}
      </div>

      {error && <p className="portal-error" role="alert">{error}</p>}
      {message && <p className="portal-success">{message}</p>}

      {loading ? (
        <p className="portal-muted">Loading…</p>
      ) : (
        <div className="fee-structures">
          {grades.map((grade) =>
            residences.map((residence) => {
              const key = keyOf(term, grade, residence);
              const saved = find(grade, residence);
              return (
                <section key={key} className="portal-card">
                  <h3>
                    Grade {grade} · {residenceNames[residence]}
                    {saved ? (
                      <small className="portal-muted"> (saved: {ksh(saved.total)})</small>
                    ) : (
                      <small className="portal-muted"> (not set)</small>
                    )}
                  </h3>
                  <FeeItemsEditor rows={drafts[key] ?? []} onChange={(rows) => setDrafts({ ...drafts, [key]: rows })} />
                  <div className="portal-form__actions">
                    <button type="button" className="portal-button" onClick={() => save(grade, residence)}>Save</button>
                    {saved && (
                      <button type="button" className="portal-button portal-button--light" onClick={() => remove(saved)}>
                        Remove
                      </button>
                    )}
                  </div>
                </section>
              );
            }),
          )}
        </div>
      )}
    </div>
  );
};

export default FeeStructures;
