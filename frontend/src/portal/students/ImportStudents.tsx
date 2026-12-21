// Admin: add many students at once from a CSV file.
// Step 1 checks the file and shows what will happen; step 2 saves it.
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client";
import type { ImportResult } from "../../api/types";
import { currentYear } from "./studentOptions";

// The template's header row and one example row. Keep in step with backend studentImport.ts.
const templateCsv = [
  "admission_no,first_name,middle_name,last_name,date_of_birth,grade,stream,pathway,subjects,admission_year,residence," +
    "parent_first_name,parent_last_name,parent_email,parent_phone",
  `PGS0001,Jane,Wanjiru,Kamau,25/03/2010,10,Rose,STEM,Biology; Chemistry; Physics,${currentYear},Boarding,` +
    "Mary,Kamau,mary.kamau@example.com,0712345678",
].join("\r\n");

function downloadTemplate() {
  const blob = new Blob([templateCsv], { type: "text/csv" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "student-import-template.csv";
  link.click();
  URL.revokeObjectURL(link.href);
}

const actionNames = { create: "Add", skip: "Skip", error: "Problem" };

const ImportStudents = () => {
  const [csv, setCsv] = useState("");
  const [fileName, setFileName] = useState("");
  const [year, setYear] = useState(String(currentYear));
  const [createLogins, setCreateLogins] = useState(true);
  const [tempPassword, setTempPassword] = useState("");

  const [result, setResult] = useState<ImportResult | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");

  const chooseFile = async (file: File | undefined) => {
    setResult(null);
    setError("");
    if (!file) return;
    setFileName(file.name);
    setCsv(await file.text());
  };

  // Changing an option after a check clears the preview (setResult(null)), since it is out of date.
  const send = async (dryRun: boolean) => {
    setWorking(true);
    setError("");
    try {
      const data = await api<ImportResult>("/students/import", {
        method: "POST",
        body: { csv, year: Number(year), createLogins, tempPassword, dryRun },
      });
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not import.");
    } finally {
      setWorking(false);
    }
  };

  const handleCheck = (event: FormEvent) => {
    event.preventDefault();
    send(true);
  };

  const preview = result?.dryRun ? result : null;
  const done = result && !result.dryRun ? result : null;

  return (
    <div>
      <p><Link to="/portal/students">← All students</Link></p>
      <h2>Import students</h2>

      <div className="portal-card">
        <h3>1. Fill in the template</h3>
        <p>
          Download the template and fill in one row per student. Only <strong>admission_no</strong>,{" "}
          <strong>first_name</strong>, <strong>last_name</strong> and <strong>grade</strong> are required.
        </p>
        <ul className="portal-muted">
          <li>
            Dates as DD/MM/YYYY. <strong>subjects</strong> lists her electives, separated with semicolons (e.g. Biology;
            Chemistry), spelled as on the <Link to="/portal/subjects">Subjects</Link> page. Core subjects can be left out.
          </li>
          <li>
            <strong>stream</strong> must match a class on the <Link to="/portal/classes">Classes</Link> page for the
            chosen school year. Add the classes first.
          </li>
          <li>Pathway: STEM, Social Sciences, or Arts and Sports Science.</li>
          <li>Residence: Day or Boarding (Day if left empty). It decides which fees she is billed.</li>
          <li>
            A parent with an email gets a parent account (or is linked to her existing one). Sisters with the same
            parent email share one parent account.
          </li>
          <li>Students already in the system (same admission number) are skipped, not changed.</li>
          <li>In Excel, use File → Save As → “CSV UTF-8”.</li>
        </ul>
        <button type="button" className="portal-button portal-button--light" onClick={downloadTemplate}>
          Download template
        </button>
      </div>

      <form className="portal-card portal-form portal-form--grid" onSubmit={handleCheck}>
        <h3>2. Check the file</h3>
        <label className="portal-field">
          CSV file
          <input type="file" accept=".csv,text/csv" onChange={(e) => chooseFile(e.target.files?.[0])} required />
        </label>
        <label className="portal-field">
          School year of the classes
          <input type="number" value={year} onChange={(e) => { setYear(e.target.value); setResult(null); }} required />
        </label>
        <label className="portal-field portal-field--inline">
          <input type="checkbox" checked={createLogins} onChange={(e) => { setCreateLogins(e.target.checked); setResult(null); }} />
          Create a portal login for each new student (she logs in with her admission number)
        </label>
        <label className="portal-field">
          Temporary password for new accounts
          <input
            value={tempPassword}
            onChange={(e) => { setTempPassword(e.target.value); setResult(null); }}
            placeholder="8+ characters"
            minLength={8}
          />
        </label>
        <p className="portal-muted portal-form__note">
          New student and parent accounts all get this password and must change it at first login.
        </p>

        {error && <p className="portal-error portal-form__note" role="alert">{error}</p>}

        <div className="portal-form__actions">
          <button className="portal-button" type="submit" disabled={working || !csv}>
            {working && !preview ? "Checking…" : "Check file"}
          </button>
          {fileName && <span className="portal-muted">{fileName}</span>}
        </div>
      </form>

      {result && (
        <div className="portal-card">
          <h3>{done ? "3. Import finished" : "3. Preview"}</h3>
          <p>
            {done ? "Added" : "Will add"} <strong>{result.summary.create}</strong> ·
            Skipped <strong>{result.summary.skip}</strong> ·
            Problems <strong>{result.summary.error}</strong>
          </p>
          {preview && result.summary.error > 0 && (
            <p className="portal-muted">
              Rows with problems will not be added. Fix them in the file and check again, or import the rest now and
              the problem rows later.
            </p>
          )}
          {preview && result.summary.create > 0 && (
            <button type="button" className="portal-button" disabled={working} onClick={() => send(false)}>
              {working ? "Importing…" : `Import ${result.summary.create} student${result.summary.create === 1 ? "" : "s"}`}
            </button>
          )}
          {done && <p><Link to="/portal/students">Go to the student list</Link></p>}

          <div className="portal-table-wrap">
            <table className="portal-table">
              <thead>
                <tr>
                  <th>Line</th>
                  <th>Adm. no.</th>
                  <th>Name</th>
                  <th>Result</th>
                  <th>Class</th>
                  <th>Login</th>
                  <th>Parent</th>
                  <th>Notes</th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map((row) => (
                  <tr key={row.line} className={row.action === "error" ? "is-error" : undefined}>
                    <td>{row.line}</td>
                    <td>{row.admissionNo}</td>
                    <td>{row.name}</td>
                    <td>{done && row.action === "create" ? "Added" : actionNames[row.action]}</td>
                    <td>{row.className}</td>
                    <td>{row.login}</td>
                    <td>{row.parent}</td>
                    <td>{row.messages.join(" ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default ImportStudents;
