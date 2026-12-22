import "./gallery.scss";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client";
import type { GalleryAlbum } from "../../api/types";
import { Paragraphs } from "../../siteContent/RichText";
import PageLoading from "../../siteContent/PageLoading";
import { galleryPage } from "../../siteContent/pages/galleryPage";
import { usePageContent } from "../../siteContent/usePageContent";
import { formatDate } from "../../utils/date";
import { galleryPhotoUrl } from "../../utils/files";

// The Gallery: published albums, newest first. Admins manage them in the portal
// (Website → Gallery); the heading is edited under Website Pages → Gallery.
const Gallery = () => {
  const c = usePageContent(galleryPage);
  const [albums, setAlbums] = useState<GalleryAlbum[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    api<{ albums: GalleryAlbum[] }>("/gallery/albums")
      .then((data) => setAlbums(data.albums))
      .catch(() => setError(true));
  }, []);

  if (!c) return <PageLoading />;

  return (
    <div className="gallery-page">
      <div className="container gallery-page__content">
        <header className="gallery-page__heading">
          <p className="gallery-page__eyebrow">{c.eyebrow}</p>
          <h2>{c.heading}</h2>
          <Paragraphs text={c.intro} />
        </header>

        {error ? (
          <p className="gallery-page__note">The photos can't be loaded right now. Please try again later.</p>
        ) : !albums ? (
          <p className="gallery-page__note">Loading photos…</p>
        ) : albums.length === 0 ? (
          <p className="gallery-page__note">Photos are coming soon.</p>
        ) : (
          <div className="album-grid">
            {albums.map((album) => (
              <Link key={album.id} to={`/gallery/${album.id}`} className="album-card">
                <span className="album-card__cover">
                  {album.coverId && (
                    <img src={galleryPhotoUrl(album.coverId, "thumb")} alt="" loading="lazy" decoding="async" />
                  )}
                </span>
                <span className="album-card__text">
                  <strong>{album.title}</strong>
                  <small>
                    {formatDate(album.date)} · {album.photoCount} photo{album.photoCount === 1 ? "" : "s"}
                  </small>
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default Gallery;
