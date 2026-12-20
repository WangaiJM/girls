// Every picture and PDF uploaded for the website. Upload here, or straight from a page's editor.
// A file used on a page can't be deleted until it is replaced there.
import { useEffect, useState, type ChangeEvent } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client";
import type { MediaFile } from "../../api/types";
import { mediaUrl } from "../../siteContent/contentHelpers";
import { formatSize, IMAGE_TYPES, isImage, pageTitle, PDF_TYPE, uploadMedia } from "./siteOptions";

const MediaLibrary = () => {
  const [files, setFiles] = useState<MediaFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    api<{ media: MediaFile[] }>("/media")
      .then((data) => setFiles(data.media))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the files."))
      .finally(() => setLoading(false));
  }, []);

  const reload = async () => setFiles((await api<{ media: MediaFile[] }>("/media")).media);

  // Uploads the chosen files one by one, so one bad file doesn't stop the rest.
  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const chosen = Array.from(e.target.files ?? []);
    e.target.value = "";
    setError("");
    setMessage("");
    const problems: string[] = [];
    let done = 0;
    for (const file of chosen) {
      setUploading(`Uploading ${file.name}…`);
      try {
        await uploadMedia(file);
        done++;
      } catch (err) {
        problems.push(`${file.name}: ${err instanceof Error ? err.message : "upload failed"}`);
      }
    }
    setUploading("");
    if (done > 0) setMessage(`${done} file${done === 1 ? "" : "s"} uploaded.`);
    if (problems.length > 0) setError(problems.join(" "));
    await reload().catch(() => undefined);
  };

  const deleteFile = async (file: MediaFile) => {
    if (!window.confirm(`Delete "${file.name}"? This can't be undone.`)) return;
    setError("");
    setMessage("");
    try {
      const res = await api<{ message: string }>(`/media/${file.id}`, { method: "DELETE" });
      setMessage(res.message);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the file.");
    }
  };

  const copyLink = async (file: MediaFile) => {
    const link = new URL(mediaUrl(`media:${file.id}`), window.location.href).href;
    await navigator.clipboard.writeText(link).catch(() => undefined);
    setMessage(`Link copied: ${link}`);
  };

  return (
    <div>
      <div className="portal-heading">
        <h2>Media Library</h2>
        <Link className="portal-button portal-button--light" to="/portal/site">
          Website Pages
        </Link>
      </div>
      <p className="portal-muted">
        Pictures (JPG, PNG, WebP or GIF, up to 5 MB) and PDFs (up to 10 MB) for the website. Large photos are made
        smaller automatically so pages load quickly.
      </p>

      <div className="portal-card">
        <label className="portal-button media-picker__upload">
          {uploading || "Upload pictures or PDFs"}
          <input type="file" multiple accept={`${IMAGE_TYPES},${PDF_TYPE}`} onChange={handleUpload} disabled={!!uploading} hidden />
        </label>
      </div>

      {error && <p className="portal-error" role="alert">{error}</p>}
      {message && <p className="portal-success">{message}</p>}

      {loading ? (
        <p className="portal-muted">Loading…</p>
      ) : files.length === 0 ? (
        <p className="portal-muted">Nothing uploaded yet.</p>
      ) : (
        <ul className="media-grid">
          {files.map((f) => (
            <li key={f.id} className="media-card">
              <a href={mediaUrl(`media:${f.id}`)} target="_blank" rel="noreferrer" className="media-card__preview">
                {isImage(f) ? <img src={mediaUrl(`media:${f.id}`)} alt="" loading="lazy" /> : <span className="media-tile__pdf">PDF</span>}
              </a>
              <p className="media-card__name" title={f.name}>{f.name}</p>
              <p className="portal-muted">
                {formatSize(f.size)} · {new Date(f.createdAt).toLocaleDateString("en-KE", { dateStyle: "medium" })}
                {f.uploadedByName && <> · {f.uploadedByName}</>}
              </p>
              <p className="portal-muted">
                {f.usedOn.length > 0 ? `Used on: ${f.usedOn.map(pageTitle).join(", ")}` : "Not used on any page"}
              </p>
              <div className="content-list__actions">
                <button type="button" className="link-button" onClick={() => copyLink(f)}>
                  Copy link
                </button>
                <button type="button" className="link-button" onClick={() => deleteFile(f)}>
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default MediaLibrary;
