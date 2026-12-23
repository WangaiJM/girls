// Super admin: who changed what in the portal, and every login. Read-only; rows are never deleted.
import { useEffect, useState, type FormEvent } from "react";
import { api } from "../../api/client";
import { formatDateTime } from "../../utils/date";
import { downloadFile } from "../results/resultOptions";
import { actionName, areaNames, auditCsv, pageName, type AuditEntry } from "./auditOptions";

type LogResponse = { entries: AuditEntry[]; hasMore: boolean };
type Filters = { from: string; to: string; area: string; who: string };

const emptyFilters: Filters = { from: "", to: "", area: "", who: "" };

function query(filters: Filters, before?: string, path = "/audit") {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value.trim()) params.set(key, value.trim());
  if (before) params.set("before", before);
  return `${path}?${params.toString()}`;
}

const AuditLog = () => {
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [opened, setOpened] = useState<string | null>(null);
  // The filters of the rows on screen (the boxes may have been changed since): the CSV uses these.
  const [shown, setShown] = useState<Filters>(emptyFilters);
  const [exporting, setExporting] = useState(false);
  const [notice, setNotice] = useState("");

  // Load the newest entries once when the page opens.
  useEffect(() => {
    api<LogResponse>(query(emptyFilters))
      .then((data) => {
        setEntries(data.entries);
        setHasMore(data.hasMore);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the audit log."))
      .finally(() => setLoading(false));
  }, []);

  // more: add the next 50 below the ones shown; otherwise start again with the filters.
  const load = async (more: boolean) => {
    setLoading(true);
    try {
      const before = more ? entries[entries.length - 1]?.id : undefined;
      const data = await api<LogResponse>(query(more ? shown : filters, before));
      if (!more) setShown(filters);
      setEntries(more ? [...entries, ...data.entries] : data.entries);
      setHasMore(data.hasMore);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the audit log.");
    }
    setLoading(false);
  };

  // Every row matching the filters on screen (not only the 50 shown), as a CSV file.
  const downloadCsv = async () => {
    setExporting(true);
    setError("");
    setNotice("");
    try {
      const data = await api<{ entries: AuditEntry[]; truncated: boolean; limit: number }>(query(shown, undefined, "/audit/export"));
      const range = shown.from || shown.to ? `${shown.from || "start"}-to-${shown.to || "today"}` : "all";
      downloadFile(`audit-log-${range}.csv`, "\uFEFF" + auditCsv(data.entries), "text/csv");
      setNotice(
        data.truncated
          ? `Downloaded the newest ${data.limit.toLocaleString()} rows only. Choose dates to download older ones.`
          : `Downloaded ${data.entries.length.toLocaleString()} row${data.entries.length === 1 ? "" : "s"}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not download the audit log.");
    }
    setExporting(false);
  };

  const search = (event: FormEvent) => {
    event.preventDefault();
    load(false);
  };

  const update = (field: keyof Filters, value: string) => setFilters({ ...filters, [field]: value });

  return (
    <div>
      <div className="portal-heading">
        <h2>Audit Log</h2>
        <div className="portal-heading__side">
          <button type="button" className="portal-button portal-button--light" onClick={downloadCsv} disabled={exporting || entries.length === 0}>
            {exporting ? "Preparing…" : "Download CSV"}
          </button>
        </div>
      </div>
      <p className="portal-muted">
        Every change made in the portal, and every login, newest first. Passwords are never recorded. Only you
        (the super admin) can see this page, and nothing here can be edited or deleted.
      </p>

      <form className="portal-toolbar" onSubmit={search}>
        <label className="fee-date-label">
          From
          <input type="date" value={filters.from} onChange={(e) => update("from", e.target.value)} />
        </label>
        <label className="fee-date-label">
          To
          <input type="date" value={filters.to} onChange={(e) => update("to", e.target.value)} />
        </label>
        <select value={filters.area} onChange={(e) => update("area", e.target.value)} aria-label="Area">
          <option value="">All areas</option>
          {Object.entries(areaNames).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
        <input
          type="search"
          placeholder="Who (name)"
          value={filters.who}
          onChange={(e) => update("who", e.target.value)}
        />
        <button className="portal-button portal-button--light" type="submit">Show</button>
      </form>

      {error && <p className="portal-error" role="alert">{error}</p>}
      {notice && <p className="portal-success">{notice}</p>}

      {entries.length === 0 ? (
        <p className="portal-muted">{loading ? "Loading…" : "Nothing recorded for these filters."}</p>
      ) : (
        <div className="portal-table-wrap">
          <table className="portal-table audit-table">
            <thead>
              <tr>
                <th>When</th>
                <th>Who</th>
                <th>What</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => {
                const page = pageName(entry);
                const failed = entry.action === "login-failed";
                return (
                  <tr key={entry.id}>
                    <td className="audit-table__when">{formatDateTime(entry.at)}</td>
                    <td>
                      {entry.actorName ?? <span className="portal-muted">Unknown</span>}
                      {entry.actorRole && <small> · {entry.actorRole}</small>}
                    </td>
                    <td>
                      <span className={failed ? "portal-status portal-status--failed" : undefined}>
                        {actionName(entry)}
                      </span>
                      {(entry.label || page) && <div><small>{entry.label ?? page}</small></div>}
                    </td>
                    <td>
                      {entry.details !== undefined || entry.ip ? (
                        opened === entry.id ? (
                          <>
                            <pre className="audit-table__details">{JSON.stringify(entry.details ?? {}, null, 2)}</pre>
                            {entry.ip && <small className="portal-muted">From {entry.ip}</small>}{" "}
                            <button type="button" className="link-button" onClick={() => setOpened(null)}>Hide</button>
                          </>
                        ) : (
                          <button type="button" className="link-button" onClick={() => setOpened(entry.id)}>Show</button>
                        )
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {hasMore && (
        <p>
          <button className="portal-button portal-button--light" type="button" onClick={() => load(true)} disabled={loading}>
            {loading ? "Loading…" : "Show older"}
          </button>
        </p>
      )}
    </div>
  );
};

export default AuditLog;
