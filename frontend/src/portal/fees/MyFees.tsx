// Students see their own fee statement; parents pick one of their daughters.
import { useEffect, useState } from "react";
import { api } from "../../api/client";
import type { FeeStatement } from "../../api/types";
import { useAuth } from "../../auth/authContext";
import { balanceText } from "./feeOptions";
import PrintButton from "../PrintButton";
import MpesaPayForm from "./MpesaPayForm";
import StudentStatement from "./StudentStatement";

type MineStudent = { id: string; name: string; admissionNo: string; balance: number };

const MyFees = () => {
  const { user } = useAuth();
  const isParent = user?.role === "parent";

  const [students, setStudents] = useState<MineStudent[]>([]);
  const [chosenId, setChosenId] = useState("");
  const [statement, setStatement] = useState<FeeStatement | null>(null);
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0); // bump to reload after a payment
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ students: MineStudent[] }>("/fees/mine")
      .then((data) => setStudents(data.students))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load fees."))
      .finally(() => setLoading(false));
  }, [version]);

  const studentId = chosenId || students[0]?.id;

  useEffect(() => {
    if (!studentId) return;
    api<FeeStatement>(`/fees/students/${studentId}/statement`)
      .then(setStatement)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the statement."));
  }, [studentId, version]);

  const chosen = students.find((s) => s.id === studentId);

  return (
    <div>
      <div className="portal-heading no-print">
        <h2>{isParent ? "Fees" : "My Fees"}</h2>
        {statement && <PrintButton label="Print statement" />}
      </div>
      {error && <p className="portal-error" role="alert">{error}</p>}
      {loading ? (
        <p className="portal-muted">Loading…</p>
      ) : !studentId ? (
        <p className="portal-muted">
          {isParent ? "No student is linked to your account yet." : "Your school record is not linked to this account yet."}{" "}
          Please contact the school office.
        </p>
      ) : (
        <>
          {students.length > 1 && (
            <div className="dash-tabs dash-tabs--pills no-print" role="tablist" aria-label="Choose a daughter">
              {students.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={s.id === studentId}
                  className={s.id === studentId ? "is-active" : ""}
                  onClick={() => setChosenId(s.id)}
                >
                  {s.name} <small>{balanceText(s.balance)}</small>
                </button>
              ))}
            </div>
          )}
          {chosen && (
            <div className="no-print">
            <MpesaPayForm
              key={chosen.id}
              studentId={chosen.id}
              admissionNo={chosen.admissionNo}
              defaultAmount={chosen.balance}
              phones={user?.phone ? [user.phone] : []}
              onPaid={() => setVersion((v) => v + 1)}
            />
            </div>
          )}
          {statement && statement.student.id === studentId && (
            <StudentStatement statement={statement} showName={isParent} />
          )}
          {/* Talks about M-Pesa payments, so it shows only while M-Pesa is open to this user. */}
          {user?.canUseMpesa && (
            <p className="portal-muted no-print">
              Questions about fees? Please contact the school bursar. M-Pesa payments show here straight away; other
              payments can take a day or two after the school receives them.
            </p>
          )}
        </>
      )}
    </div>
  );
};

export default MyFees;
