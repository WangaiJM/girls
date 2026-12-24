// Admins: one Gallery album. Change its details, add photos, caption, reorder and delete them,
// choose the cover, and publish or hide the album. Photos are reordered by dragging a photo onto
// another one's place (computers), or with the arrow buttons (keyboards and phones).
// "Move" sends a photo (with its caption) to the end of another album.
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../../api/client";
import type { GalleryAlbum, GalleryPhoto } from "../../api/types";
import { galleryPhotoUrl } from "../../utils/files";
import { GALLERY_TYPES, moveItem, moveItemTo, uploadGalleryPhoto } from "./galleryOptions";

type AlbumResponse = { album: GalleryAlbum; photos: GalleryPhoto[] };

const GalleryAlbumEdit = () => {
  const { albumId } = useParams();
  const navigate = useNavigate();

  const [album, setAlbum] = useState<GalleryAlbum | null>(null);
  const [photos, setPhotos] = useState<GalleryPhoto[]>([]);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [description, setDescription] = useState("");

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [upload, setUpload] = useState<{ done: number; total: number } | null>(null);
  const [uploadErrors, setUploadErrors] = useState<string[]>([]);
  const [dragFrom, setDragFrom] = useState<number | null>(null); // the photo being dragged
  const [dragOver, setDragOver] = useState<number | null>(null); // where it would land
  // Moving a photo to another album: the other albums, the photo being moved and the album chosen.
  const [otherAlbums, setOtherAlbums] = useState<GalleryAlbum[]>([]);
  const [moving, setMoving] = useState<string | null>(null);
  const [moveTo, setMoveTo] = useState("");

  const showAlbum = (data: GalleryAlbum) => {
    setAlbum(data);
    setTitle(data.title);
    setDate(data.date);
    setDescription(data.description);
  };

  useEffect(() => {
    api<AlbumResponse>(`/gallery/albums/${albumId}`)
      .then((data) => {
        showAlbum(data.album);
        setPhotos(data.photos);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the album."));
    api<{ albums: GalleryAlbum[] }>("/gallery/manage")
      .then((data) => setOtherAlbums(data.albums.filter((a) => a.id !== albumId)))
      .catch(() => setOtherAlbums([]));
  }, [albumId]);

  // The album list's numbers (photo count, cover) after photos change.
  const reloadAlbum = async () => {
    const data = await api<AlbumResponse>(`/gallery/albums/${albumId}`);
    setAlbum(data.album);
  };

  const run = async (action: () => Promise<string | void>) => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const done = await action();
      if (done) setMessage(done);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  const patchAlbum = (body: Record<string, unknown>) =>
    run(async () => {
      const res = await api<{ album: GalleryAlbum; message: string }>(`/gallery/albums/${albumId}`, {
        method: "PATCH",
        body,
      });
      showAlbum(res.album);
      return res.message;
    });

  const saveDetails = (event: FormEvent) => {
    event.preventDefault();
    patchAlbum({ title, date, description });
  };

  const deleteAlbum = () => {
    if (!album) return;
    if (!window.confirm(`Delete the album "${album.title}" and all ${photos.length} of its photos? This cannot be undone.`)) return;
    run(async () => {
      await api(`/gallery/albums/${albumId}`, { method: "DELETE" });
      navigate("/portal/gallery");
    });
  };

  // Uploads the chosen photos one at a time, so a big batch doesn't overload the server
  // and each one shows up as soon as it's in.
  const addPhotos = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;
    setError("");
    setMessage("");
    setUploadErrors([]);
    const failed: string[] = [];
    for (const [index, file] of files.entries()) {
      setUpload({ done: index, total: files.length });
      try {
        const photo = await uploadGalleryPhoto(albumId!, file);
        setPhotos((current) => [...current, photo]);
      } catch (err) {
        failed.push(`${file.name}: ${err instanceof Error ? err.message : "could not upload."}`);
      }
    }
    setUpload(null);
    setUploadErrors(failed);
    const added = files.length - failed.length;
    if (added > 0) setMessage(`${added} photo${added === 1 ? "" : "s"} added.`);
    await reloadAlbum().catch(() => undefined);
  };

  const saveCaption = (photo: GalleryPhoto, caption: string) => {
    if (caption.trim() === photo.caption) return;
    run(async () => {
      const res = await api<{ photo: GalleryPhoto; message: string }>(`/gallery/photos/${photo.id}`, {
        method: "PATCH",
        body: { caption },
      });
      setPhotos((current) => current.map((p) => (p.id === photo.id ? res.photo : p)));
      return res.message;
    });
  };

  const move = (index: number, step: -1 | 1) => saveOrder(moveItem(photos, index, step));

  const endDrag = () => {
    setDragFrom(null);
    setDragOver(null);
  };

  const drop = (index: number) => {
    if (dragFrom !== null) saveOrder(moveItemTo(photos, dragFrom, index));
    endDrag();
  };

  // Shows the new order straight away, saves it, and puts the old order back if saving fails.
  const saveOrder = (reordered: GalleryPhoto[]) => {
    if (reordered === photos) return;
    const before = photos;
    setPhotos(reordered);
    run(async () => {
      try {
        await api(`/gallery/albums/${albumId}/order`, { method: "PUT", body: { photoIds: reordered.map((p) => p.id) } });
        await reloadAlbum();
      } catch (err) {
        setPhotos(before);
        throw err;
      }
    });
  };

  const deletePhoto = (photo: GalleryPhoto) => {
    if (!window.confirm("Delete this photo? This cannot be undone.")) return;
    run(async () => {
      const res = await api<{ message: string }>(`/gallery/photos/${photo.id}`, { method: "DELETE" });
      setPhotos((current) => current.filter((p) => p.id !== photo.id));
      await reloadAlbum();
      return res.message;
    });
  };

  const startMove = (photo: GalleryPhoto) => {
    setMoving(photo.id);
    setMoveTo("");
  };

  const movePhoto = (photo: GalleryPhoto) => {
    if (!moveTo) return;
    run(async () => {
      const res = await api<{ message: string }>(`/gallery/photos/${photo.id}/move`, {
        method: "POST",
        body: { albumId: moveTo },
      });
      setPhotos((current) => current.filter((p) => p.id !== photo.id));
      setMoving(null);
      await reloadAlbum();
      return res.message;
    });
  };

  if (!album) {
    return (
      <div>
        <p className="portal-muted">
          <Link to="/portal/gallery">← All albums</Link>
        </p>
        {error ? <p className="portal-error" role="alert">{error}</p> : <p className="portal-muted">Loading…</p>}
      </div>
    );
  }

  return (
    <div>
      <div className="portal-heading">
        <h2>{album.title}</h2>
        <span className={`portal-status portal-status--${album.published ? "live" : "scheduled"}`}>
          {album.published ? "Published" : "Draft"}
        </span>
      </div>
      <p className="portal-muted">
        <Link to="/portal/gallery">← All albums</Link>
        {album.published && (
          <>
            {" · "}
            <a href={`/gallery/${album.id}`} target="_blank" rel="noopener noreferrer">
              View on the website
            </a>
          </>
        )}
      </p>

      {error && <p className="portal-error" role="alert">{error}</p>}
      {message && <p className="portal-success">{message}</p>}

      <div className="portal-card album-publish">
        <p>
          {album.published
            ? "This album is on the website's Gallery."
            : photos.length === 0
              ? "This album is a draft. Add photos, then publish it."
              : "This album is a draft: only admins can see it."}
        </p>
        <div className="portal-form__actions">
          {album.published ? (
            <button type="button" className="portal-button portal-button--light" disabled={busy} onClick={() => patchAlbum({ published: false })}>
              Hide from the website
            </button>
          ) : (
            <button type="button" className="portal-button" disabled={busy || photos.length === 0} onClick={() => patchAlbum({ published: true })}>
              Publish on the website
            </button>
          )}
          <button type="button" className="portal-button portal-button--light danger" disabled={busy} onClick={deleteAlbum}>
            Delete album
          </button>
        </div>
      </div>

      <form className="portal-card portal-form portal-form--wide" onSubmit={saveDetails}>
        <h3>Album details</h3>
        <div className="portal-form__row">
          <label className="portal-field">
            Title
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required />
          </label>
          <label className="portal-field">
            Date of the event
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </label>
        </div>
        <label className="portal-field">
          Description (optional)
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} maxLength={1000} />
        </label>
        <div className="portal-form__actions">
          <button className="portal-button" type="submit" disabled={busy}>
            Save details
          </button>
        </div>
      </form>

      <div className="portal-card">
        <div className="portal-heading">
          <h3>Photos ({photos.length})</h3>
          <label className={`portal-button${upload ? " is-disabled" : ""}`}>
            {upload ? `Uploading ${upload.done + 1} of ${upload.total}…` : "Add photos"}
            <input type="file" accept={GALLERY_TYPES} multiple hidden disabled={!!upload} onChange={addPhotos} />
          </label>
        </div>
        <p className="portal-muted">
          Choose several photos at once if you like. Big phone photos are made smaller before upload. Captions show
          under each photo on the website; press Enter or click away to save one. To change the order, drag a photo
          to its new place, or use the arrow buttons. Move puts a photo at the end of another album.
        </p>
        {uploadErrors.length > 0 && (
          <div className="portal-error" role="alert">
            Some photos weren't added:
            <ul>
              {uploadErrors.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          </div>
        )}

        {photos.length === 0 ? (
          <p className="portal-muted">No photos yet.</p>
        ) : (
          <ul className="photo-admin-grid">
            {photos.map((photo, index) => {
              const isCover = album.coverId === photo.id;
              return (
                <li
                  key={photo.id}
                  className={[
                    "photo-admin-card",
                    dragFrom === index ? "is-dragging" : "",
                    dragOver === index && dragFrom !== index ? "is-drop-target" : "",
                  ].join(" ")}
                  onDragOver={(e) => {
                    if (dragFrom === null) return; // not one of our photos (e.g. a file from the desktop)
                    e.preventDefault();
                    if (dragOver !== index) setDragOver(index);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    drop(index);
                  }}
                >
                  {/* The photo is the drag handle, so typing in the caption box still works normally. */}
                  <a
                    href={galleryPhotoUrl(photo.id)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="photo-admin-card__image"
                    draggable={!busy}
                    title="Drag to move, click to open"
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", photo.id); // Firefox only drags with data set
                      const card = e.currentTarget.closest("li");
                      if (card) e.dataTransfer.setDragImage(card, 40, 40);
                      setDragFrom(index);
                    }}
                    onDragEnd={endDrag}
                  >
                    <img
                      src={galleryPhotoUrl(photo.id, "thumb")}
                      alt={photo.caption || `Photo ${index + 1}`}
                      loading="lazy"
                      draggable={false}
                    />
                    {isCover && <span className="portal-badge">Cover</span>}
                  </a>
                  <input
                    className="photo-admin-card__caption"
                    aria-label={`Caption for photo ${index + 1}`}
                    placeholder="Add a caption"
                    defaultValue={photo.caption}
                    maxLength={300}
                    onBlur={(e) => saveCaption(photo, e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        e.currentTarget.blur();
                      }
                    }}
                  />
                  <div className="photo-admin-card__actions">
                    <button type="button" onClick={() => move(index, -1)} disabled={busy || index === 0} aria-label="Move earlier" title="Move earlier">
                      ←
                    </button>
                    <button type="button" onClick={() => move(index, 1)} disabled={busy || index === photos.length - 1} aria-label="Move later" title="Move later">
                      →
                    </button>
                    {!isCover && (
                      <button type="button" onClick={() => patchAlbum({ cover: photo.id })} disabled={busy}>
                        Make cover
                      </button>
                    )}
                    {otherAlbums.length > 0 && (
                      <button type="button" onClick={() => startMove(photo)} disabled={busy || moving === photo.id}>
                        Move
                      </button>
                    )}
                    <button type="button" className="danger" onClick={() => deletePhoto(photo)} disabled={busy}>
                      Delete
                    </button>
                  </div>
                  {moving === photo.id && (
                    <div className="photo-admin-card__move">
                      <select
                        value={moveTo}
                        onChange={(e) => setMoveTo(e.target.value)}
                        aria-label={`Album to move photo ${index + 1} to`}
                        autoFocus
                      >
                        <option value="">Move to album…</option>
                        {otherAlbums.map((other) => (
                          <option key={other.id} value={other.id}>
                            {other.title}
                            {other.published ? "" : " (draft)"}
                          </option>
                        ))}
                      </select>
                      <div className="photo-admin-card__actions">
                        <button type="button" onClick={() => movePhoto(photo)} disabled={busy || !moveTo}>
                          Move here
                        </button>
                        <button type="button" onClick={() => setMoving(null)} disabled={busy}>
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};

export default GalleryAlbumEdit;
