// Edit one public website page. Saving makes the change live at once; the page before
// the last save is kept, so "Undo last save" can bring it back.
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../../api/client";
import { useAuth } from "../../auth/authContext";
import type { SitePageStatus } from "../../api/types";
import { changedFields, mergeContent } from "../../siteContent/contentHelpers";
import type { PageValues, SitePage } from "../../siteContent/siteContentTypes";
import { sitePages } from "../../siteContent/sitePages";
import { setCachedPage } from "../../siteContent/usePageContent";
import ContentFieldInput from "./ContentFieldInput";

const EditSitePage = () => {
  const { page: pageId } = useParams();
  const page = sitePages.find((p) => p.id === pageId);
  if (!page) return <p className="portal-error">Unknown page.</p>;
  // A new editor for each page, so nothing carries over when switching pages.
  return <PageEditor key={page.id} page={page} />;
};

type Saved = Record<string, unknown>;

const PageEditor = ({ page }: { page: SitePage }) => {
  const { user } = useAuth();
  const [values, setValues] = useState<PageValues | null>(null);
  const [savedValues, setSavedValues] = useState<PageValues | null>(null); // what is live now
  const [canUndo, setCanUndo] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Shows content from the server (after loading, saving or undoing) in the form.
  const showContent = (content: Saved) => {
    const merged = mergeContent(page.defaults, content);
    setValues(merged);
    setSavedValues(merged);
    setCachedPage(page.id, content);
  };

  useEffect(() => {
    Promise.all([api<{ content: Saved }>(`/site/pages/${page.id}`), api<{ pages: SitePageStatus[] }>("/site/pages")])
      .then(([data, status]) => {
        const merged = mergeContent(page.defaults, data.content);
        setValues(merged);
        setSavedValues(merged);
        setCanUndo(status.pages.find((p) => p.page === page.id)?.canUndo ?? false);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the page."));
  }, [page]);

  const unsaved = values !== null && JSON.stringify(values) !== JSON.stringify(savedValues);

  // Warn before closing the tab with unsaved changes.
  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  // Sends the content to the server; every action here goes through this.
  const run = async (request: () => Promise<{ content: Saved; message: string }>) => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await request();
      showContent(res.content);
      setCanUndo(true);
      setMessage(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the page.");
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    run(() => api(`/site/pages/${page.id}`, { method: "PUT", body: { content: changedFields(page.defaults, values!) } }));

  const undo = () => {
    if (!window.confirm("Go back to how the page was before the last save? This is live at once.")) return;
    run(() => api(`/site/pages/${page.id}/undo`, { method: "POST" }));
  };

  const restoreOriginal = () => {
    if (!window.confirm(`Put back the original text and pictures on the whole ${page.title} page? This is live at once. You can undo it afterwards.`)) {
      return;
    }
    run(() => api(`/site/pages/${page.id}`, { method: "PUT", body: { content: {} } }));
  };

  const discard = () => {
    if (window.confirm("Throw away the changes you haven't saved?")) setValues(savedValues);
  };

  return (
    <div className="site-editor">
      <div className="portal-heading">
        <h2>Edit: {page.title}</h2>
        <div className="portal-heading__side">
          {page.path && (
            <a className="portal-button portal-button--light" href={page.path} target="_blank" rel="noreferrer">
              View page ↗
            </a>
          )}
          <Link className="portal-button portal-button--light" to="/portal/site">
            All pages
          </Link>
        </div>
      </div>
      <p className="portal-muted">{page.description} Changes go live as soon as you save.</p>

      {!values ? (
        error ? <p className="portal-error" role="alert">{error}</p> : <p className="portal-muted">Loading…</p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          {page.sections.map((section) => (
            <section key={section.title} className="portal-card site-editor__section">
              <h3>{section.title}</h3>
              {section.fields.map((field) => (
                <ContentFieldInput
                  key={field.key}
                  field={field}
                  value={values[field.key]}
                  original={page.defaults[field.key]}
                  onChange={(value) => setValues({ ...values, [field.key]: value })}
                />
              ))}
            </section>
          ))}

          <div className="site-editor__actions">
            {error && <p className="portal-error" role="alert">{error}</p>}
            {message && <p className="portal-success">{message}</p>}
            <div className="portal-form__actions">
              <button className="portal-button" type="submit" disabled={busy || !unsaved}>
                {busy ? "Saving…" : unsaved ? "Save and publish" : "No unsaved changes"}
              </button>
              {unsaved && (
                <button className="portal-button portal-button--light" type="button" onClick={discard} disabled={busy}>
                  Discard changes
                </button>
              )}
              {canUndo && !unsaved && (
                <button className="portal-button portal-button--light" type="button" onClick={undo} disabled={busy}>
                  Undo last save
                </button>
              )}
              {/* Throwing away every change on the page is for the super admin only. */}
              {!unsaved && user?.isSuperAdmin && (
                <button className="portal-button portal-button--light" type="button" onClick={restoreOriginal} disabled={busy}>
                  Restore original page
                </button>
              )}
            </div>
          </div>
        </form>
      )}
    </div>
  );
};

export default EditSitePage;
