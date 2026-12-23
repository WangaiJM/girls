// Principal's Email: the principal@ mailbox (the same mail as in webmail), for the person who logs in
// with that address and the super admin. Folders, a list of emails, a reader and a compose panel.
import { useEffect, useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { api } from "../../api/client";
import type { MailFolder, MailSummary } from "../../api/types";
import MailCompose from "./MailCompose";
import MailReader from "./MailReader";
import { emptyDraft, peopleNames, shortWhen, type Draft } from "./mailboxOptions";

type ListResponse = { messages: MailSummary[]; total: number; page: number; pageSize: number };

const Mailbox = () => {
  const [address, setAddress] = useState("");
  const [folders, setFolders] = useState<MailFolder[]>([]);
  const [folder, setFolder] = useState("INBOX");
  const [page, setPage] = useState(1);
  const [searchText, setSearchText] = useState("");
  const [q, setQ] = useState("");
  const [list, setList] = useState<ListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [openUid, setOpenUid] = useState<number | null>(null);
  // Website Messages → "Reply from principal@" opens this page with a draft ready.
  const location = useLocation();
  const navigate = useNavigate();
  const [draft, setDraft] = useState<Draft | null>(() => (location.state as { draft?: Draft } | null)?.draft ?? null);
  // Forget the draft in the page's history, so going back or reloading doesn't open it again.
  useEffect(() => {
    if ((location.state as { draft?: Draft } | null)?.draft) navigate(".", { replace: true, state: null });
  }, [location.state, navigate]);
  // Bumped to load the list and folders again (after sending, moving, or the 60-second check).
  const [reloadKey, setReloadKey] = useState(0);

  const current = folders.find((f) => f.path === folder);
  const isSentFolder = current?.specialUse === "\\Sent" || current?.specialUse === "\\Drafts";

  useEffect(() => {
    api<{ address: string; folders: MailFolder[] }>("/mailbox/folders")
      .then((data) => {
        setAddress(data.address);
        setFolders(data.folders);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not open the mailbox."));
  }, [reloadKey]);

  useEffect(() => {
    const params = new URLSearchParams({ folder, page: String(page) });
    if (q) params.set("q", q);
    api<ListResponse>(`/mailbox/messages?${params}`)
      .then((data) => {
        setList(data);
        setError("");
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the emails."))
      .finally(() => setLoading(false));
  }, [folder, page, q, reloadKey]);

  // Look for new mail every minute while the page is open (not while writing, to keep things calm).
  useEffect(() => {
    const timer = setInterval(() => {
      if (!draft) setReloadKey((key) => key + 1);
    }, 60000);
    return () => clearInterval(timer);
  }, [draft]);

  const reload = () => setReloadKey((key) => key + 1);

  const openFolder = (path: string) => {
    setFolder(path);
    setPage(1);
    setQ("");
    setSearchText("");
    setOpenUid(null);
    setLoading(true);
  };

  const search = (event: FormEvent) => {
    event.preventDefault();
    setQ(searchText.trim());
    setPage(1);
    setLoading(true);
  };

  // Opening an email marks it read on the server; show that straight away too.
  const openEmail = (uid: number) => {
    setOpenUid(uid);
    setNotice("");
    setList((old) => old && { ...old, messages: old.messages.map((m) => (m.uid === uid ? { ...m, seen: true } : m)) });
  };

  const afterChange = (message: string, closeReader: boolean) => {
    setNotice(message);
    if (closeReader) setOpenUid(null);
    reload();
  };

  const first = list && list.total > 0 ? (list.page - 1) * list.pageSize + 1 : 0;
  const last = list ? Math.min(list.total, list.page * list.pageSize) : 0;

  return (
    <div className="mailbox">
      <div className="portal-heading">
        <div>
          <h2>Principal's Email</h2>
          {address && <p className="portal-muted">{address}: the same emails as in webmail.</p>}
        </div>
        <button type="button" className="portal-button" onClick={() => setDraft(emptyDraft())}>
          New email
        </button>
      </div>

      <div className="dash-tabs dash-tabs--pills mailbox__folders" role="tablist" aria-label="Folders">
        {folders.map((f) => (
          <button
            key={f.path}
            type="button"
            role="tab"
            aria-selected={f.path === folder}
            className={f.path === folder ? "is-active" : undefined}
            onClick={() => openFolder(f.path)}
          >
            {f.label}
            {f.unseen > 0 && <span className="mailbox__unseen">{f.unseen}</span>}
          </button>
        ))}
      </div>

      <form className="portal-toolbar" onSubmit={search}>
        <input
          type="search"
          placeholder="Search sender, recipient or subject"
          value={searchText}
          onChange={(event) => setSearchText(event.target.value)}
          aria-label="Search emails"
        />
        <button className="portal-button portal-button--light" type="submit">Search</button>
        {q && (
          <button className="link-button" type="button" onClick={() => openFolder(folder)}>
            Clear
          </button>
        )}
        <button className="link-button mailbox__refresh" type="button" onClick={reload}>
          Refresh
        </button>
      </form>

      {notice && <p className="portal-success">{notice}</p>}
      {error && <p className="portal-error" role="alert">{error}</p>}

      {loading && !list ? (
        <p className="portal-muted">Opening the mailbox…</p>
      ) : list && list.messages.length === 0 ? (
        <p className="portal-muted">{q ? "No emails match that search." : "No emails in this folder."}</p>
      ) : (
        list && (
          <div className="portal-table-wrap">
            <table className="portal-table mailbox__table">
              <thead>
                <tr>
                  <th className="mailbox__who">{isSentFolder ? "To" : "From"}</th>
                  <th>Subject</th>
                  <th className="mailbox__when">Date</th>
                </tr>
              </thead>
              <tbody>
                {list.messages.map((m) => (
                  <tr key={m.uid} className={`mailbox__row${m.seen ? "" : " is-unread"}${openUid === m.uid ? " is-selected" : ""}`}>
                    <td className="mailbox__who">
                      {m.flagged && <span className="mailbox__star" title="Starred">★ </span>}
                      {peopleNames(isSentFolder ? m.to : m.from) || "(unknown)"}
                    </td>
                    <td>
                      <button type="button" className="mailbox__open" onClick={() => openEmail(m.uid)}>
                        {m.subject || "(no subject)"}
                        {m.attachments && <span className="mailbox__clip" title="Has attachments"> 📎</span>}
                        {m.answered && <span className="portal-muted mailbox__answered"> · replied</span>}
                      </button>
                      <span className="mailbox__who-small">{peopleNames(isSentFolder ? m.to : m.from)}</span>
                    </td>
                    <td className="mailbox__when">{shortWhen(m.date)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {list && list.total > list.pageSize && (
        <div className="mailbox__pager">
          <button type="button" className="portal-button portal-button--light" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Newer
          </button>
          <span className="portal-muted">
            {first}–{last} of {list.total}
          </span>
          <button type="button" className="portal-button portal-button--light" disabled={last >= list.total} onClick={() => setPage(page + 1)}>
            Older
          </button>
        </div>
      )}

      {openUid !== null && (
        <MailReader
          key={`${folder}-${openUid}`}
          folder={folder}
          folderUse={current?.specialUse ?? ""}
          uid={openUid}
          ownAddress={address}
          onClose={() => setOpenUid(null)}
          onWrite={(next) => {
            setOpenUid(null); // one panel at a time
            setDraft(next);
          }}
          onChanged={afterChange}
        />
      )}

      {draft && (
        <MailCompose
          draft={draft}
          onClose={() => setDraft(null)}
          onSent={(message) => {
            setDraft(null);
            afterChange(message, false);
          }}
        />
      )}
    </div>
  );
};

export default Mailbox;
