// Choose a picture (or PDF) for a page field: from the files already uploaded, or upload a new one.
import { useEffect, useState, type ChangeEvent } from "react";
import { api } from "../../api/client";
import type { MediaFile } from "../../api/types";
import { mediaUrl } from "../../siteContent/contentHelpers";
import { IMAGE_TYPES, isImage, PDF_TYPE, uploadMedia } from "./siteOptions";

type MediaPickerProps = {
  kind: "image" | "file";
  onChoose: (value: string) => void; // gets "media:<id>"
  onClose: () => void;
};

const MediaPicker = ({ kind, onChoose, onClose }: MediaPickerProps) => {
  const [files, setFiles] = useState<MediaFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ media: MediaFile[] }>("/media")
      .then((data) => setFiles(data.media))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the files."))
      .finally(() => setLoading(false));
  }, []);

  const shown = files.filter((f) => (kind === "image" ? isImage(f) : !isImage(f)));

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const media = await uploadMedia(file);
      onChoose(`media:${media.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload the file.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="media-picker">
      <div className="media-picker__top">
        <label className="portal-button media-picker__upload">
          {uploading ? "Uploading…" : kind === "image" ? "Upload a new picture" : "Upload a new PDF"}
          <input type="file" accept={kind === "image" ? IMAGE_TYPES : PDF_TYPE} onChange={handleUpload} disabled={uploading} hidden />
        </label>
        <button type="button" className="portal-button portal-button--light" onClick={onClose}>
          Cancel
        </button>
      </div>
      {error && <p className="portal-error" role="alert">{error}</p>}
      {loading ? (
        <p className="portal-muted">Loading…</p>
      ) : shown.length === 0 ? (
        <p className="portal-muted">Nothing uploaded yet. Upload one above.</p>
      ) : (
        <>
          <p className="portal-muted">Or choose one already uploaded:</p>
          <ul className="media-grid media-grid--small">
            {shown.map((f) => (
              <li key={f.id}>
                <button type="button" className="media-tile" onClick={() => onChoose(`media:${f.id}`)} title={f.name}>
                  {isImage(f) ? (
                    <img src={mediaUrl(`media:${f.id}`)} alt="" loading="lazy" />
                  ) : (
                    <span className="media-tile__pdf">PDF</span>
                  )}
                  <span className="media-tile__name">{f.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
};

export default MediaPicker;
