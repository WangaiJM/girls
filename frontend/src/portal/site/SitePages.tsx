// The public website pages admins can edit, with when each was last changed.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client";
import type { SitePageStatus } from "../../api/types";
import { sitePages } from "../../siteContent/sitePages";

const SitePages = () => {
  const [status, setStatus] = useState<SitePageStatus[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ pages: SitePageStatus[] }>("/site/pages")
      .then((data) => setStatus(data.pages))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the pages."));
  }, []);

  const lastChange = (id: string) => {
    const s = status.find((p) => p.page === id);
    if (!s?.updatedAt) return <span className="portal-muted">Never edited</span>;
    const when = new Date(s.updatedAt).toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" });
    return (
      <>
        {when}
        {s.updatedByName && <> · {s.updatedByName}</>}
        <br />
        <small className="portal-muted">
          {s.changedFields === 0 ? "Original text" : `${s.changedFields} part${s.changedFields === 1 ? "" : "s"} changed`}
        </small>
      </>
    );
  };

  return (
    <div>
      <div className="portal-heading">
        <h2>Website Pages</h2>
        <Link className="portal-button portal-button--light" to="/portal/media">
          Media Library
        </Link>
      </div>
      <p className="portal-muted">
        Change the text and pictures on the public website. A saved change is live straight away. The Gallery's albums
        and photos are managed under <Link to="/portal/gallery">Gallery</Link>.
      </p>
      {error && <p className="portal-error" role="alert">{error}</p>}

      <div className="portal-table-wrap">
        <table className="portal-table">
          <thead>
            <tr>
              <th>Page</th>
              <th>What you can change</th>
              <th>Last changed</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {sitePages.map((page) => (
              <tr key={page.id}>
                <td>
                  <strong>{page.title}</strong>
                </td>
                <td>{page.description}</td>
                <td>{lastChange(page.id)}</td>
                <td className="portal-table__actions">
                  <Link to={`/portal/site/${page.id}`}>Edit</Link>
                  {page.path && (
                    <a href={page.path} target="_blank" rel="noreferrer">
                      View ↗
                    </a>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default SitePages;
