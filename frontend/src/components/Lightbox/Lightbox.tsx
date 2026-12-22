// Shows one photo large over the page, with its caption and Previous / Next.
// Keyboard: ← → to move, Esc to close. Phones: swipe left or right.
import "./lightbox.scss";
import { useEffect, useRef, type TouchEvent } from "react";
import { galleryPhotoUrl } from "../../utils/files";

type Props = {
  photos: { id: string; caption: string }[];
  index: number;
  onChange: (index: number) => void;
  onClose: () => void;
};

const Lightbox = ({ photos, index, onChange, onClose }: Props) => {
  const closeRef = useRef<HTMLButtonElement>(null);
  const touchStartX = useRef<number | null>(null);
  const photo = photos[index];
  const count = photos.length;

  const previous = () => onChange((index - 1 + count) % count);
  const next = () => onChange((index + 1) % count);

  // Keyboard controls, and keep the page behind from scrolling while open.
  // Refs to the latest handlers let the listener stay the same while the photo changes.
  const handlers = useRef({ previous, next, onClose });
  useEffect(() => {
    handlers.current = { previous, next, onClose };
  });
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") handlers.current.onClose();
      else if (event.key === "ArrowLeft") handlers.current.previous();
      else if (event.key === "ArrowRight") handlers.current.next();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      opener?.focus(); // back to the photo that was opened
    };
  }, []);

  // Load the photos either side, so Next and Previous show at once.
  useEffect(() => {
    for (const step of [1, -1]) {
      const neighbour = photos[(index + step + count) % count];
      if (neighbour) new Image().src = galleryPhotoUrl(neighbour.id);
    }
  }, [index, photos, count]);

  const onTouchStart = (event: TouchEvent) => {
    touchStartX.current = event.touches[0].clientX;
  };
  const onTouchEnd = (event: TouchEvent) => {
    if (touchStartX.current === null) return;
    const moved = event.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (moved > 50) previous();
    else if (moved < -50) next();
  };

  if (!photo) return null;

  return (
    <div
      className="lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={photo.caption || `Photo ${index + 1} of ${count}`}
      onClick={(event) => event.target === event.currentTarget && onClose()}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <button ref={closeRef} type="button" className="lightbox__close" onClick={onClose} aria-label="Close">
        ×
      </button>

      {count > 1 && (
        <button type="button" className="lightbox__nav lightbox__nav--prev" onClick={previous} aria-label="Previous photo">
          ‹
        </button>
      )}

      <figure className="lightbox__figure">
        {/* key: show the new photo straight away instead of keeping the old one until it loads */}
        <img key={photo.id} src={galleryPhotoUrl(photo.id)} alt={photo.caption} />
        <figcaption>
          {photo.caption && <span>{photo.caption}</span>}
          <small>
            {index + 1} / {count}
          </small>
        </figcaption>
      </figure>

      {count > 1 && (
        <button type="button" className="lightbox__nav lightbox__nav--next" onClick={next} aria-label="Next photo">
          ›
        </button>
      )}
    </div>
  );
};

export default Lightbox;
