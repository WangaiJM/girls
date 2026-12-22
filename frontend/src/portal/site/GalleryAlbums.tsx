// Admins: the Gallery's albums, drafts included, and a form to start a new one.
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../../api/client";
import type { GalleryAlbum } from "../../api/types";
import { formatDate, toDateInput } from "../../utils/date";
import { galleryPhotoUrl } from "../../utils/files";

const GalleryAlbums = () => {
  const navigate = useNavigate();
  const [albums, setAlbums] = useState<GalleryAlbum[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(toDateInput(new Date().toISOString()));
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api<{ albums: GalleryAlbum[] }>("/gallery/manage")
      .then((data) => setAlbums(data.albums))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the albums."))
      .finally(() => setLoading(false));
  }, []);

  // A new album opens straight away, ready for its photos.
  const createAlbum = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await api<{ album: GalleryAlbum }>("/gallery/albums", {
        method: "POST",
        body: { title, date, description },
      });
      navigate(`/portal/gallery/${res.album.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the album.");
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="portal-heading">
        <h2>Gallery</h2>
        {!showForm && (
          <button type="button" className="portal-button" onClick={() => setShowForm(true)}>
            New album
          </button>
        )}
      </div>
      <p className="portal-muted">
        Albums of photos for the website's Gallery, newest first. A new album stays a draft, hidden from the website,
        until you publish it. The Gallery's heading is changed under{" "}
        <Link to="/portal/site/gallery">Website Pages → Gallery</Link>.
      </p>

      {showForm && (
        <form className="portal-card portal-form portal-form--wide" onSubmit={createAlbum}>
          <h3>New album</h3>
          <label className="portal-field">
            Title
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required placeholder="e.g. Sports Day 2026" />
          </label>
          <label className="portal-field">
            Date of the event
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </label>
          <label className="portal-field">
            Description (optional)
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} maxLength={1000} />
          </label>
          <div className="portal-form__actions">
            <button className="portal-button" type="submit" disabled={saving}>
              {saving ? "Creating…" : "Create and add photos"}
            </button>
            <button className="portal-button portal-button--light" type="button" onClick={() => setShowForm(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {error && <p className="portal-error" role="alert">{error}</p>}

      {loading ? (
        <p className="portal-muted">Loading…</p>
      ) : albums.length === 0 ? (
        <p className="portal-muted">No albums yet. Start one with “New album”.</p>
      ) : (
        <div className="album-admin-grid">
          {albums.map((album) => (
            <Link key={album.id} to={`/portal/gallery/${album.id}`} className="portal-card album-admin-card">
              <span className="album-admin-card__cover">
                {album.coverId ? <img src={galleryPhotoUrl(album.coverId, "thumb")} alt="" loading="lazy" /> : <span>No photos yet</span>}
              </span>
              <span className="album-admin-card__text">
                <strong>{album.title}</strong>
                <small>
                  {formatDate(album.date)} · {album.photoCount} photo{album.photoCount === 1 ? "" : "s"}
                </small>
                <span className={`portal-status portal-status--${album.published ? "live" : "scheduled"}`}>
                  {album.published ? "Published" : "Draft"}
                </span>
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
};

export default GalleryAlbums;
