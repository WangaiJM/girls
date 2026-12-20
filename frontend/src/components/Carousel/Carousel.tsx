import "./carousel.scss";
import { useEffect, useState } from "react";
import { mediaUrl, safeHref } from "../../siteContent/contentHelpers";

// The slides and the college button are set in the portal (Website Pages → Home).
type CarouselProps = {
  slides: { image: string; alt: string }[];
  linkLabel: string;
  linkUrl: string;
};

const Carousel = ({ slides, linkLabel, linkUrl }: CarouselProps) => {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (slides.length < 2) return;

    const timerId = window.setInterval(() => {
      setIndex((currentIndex) => (currentIndex + 1) % slides.length);
    }, 5000);

    return () => window.clearInterval(timerId);
  }, [slides.length]);

  // If slides were removed while showing a later one, start again from the first.
  const current = index < slides.length ? index : 0;
  const href = safeHref(linkUrl);

  const showPrevious = () => {
    setIndex(
      (currentIndex) => (currentIndex - 1 + slides.length) % slides.length,
    );
  };

  const showNext = () => {
    setIndex((currentIndex) => (currentIndex + 1) % slides.length);
  };

  return (
    <section className="carousel" aria-label="School highlights">
      <div
        className="carousel__images"
        style={{ transform: `translateX(-${current * 100}%)` }}
      >
        {slides.map((slide, i) => (
          <img key={i} src={mediaUrl(slide.image)} alt={slide.alt} />
        ))}
      </div>
      {/* Arrows only make sense with two or more slides. */}
      {slides.length > 1 && (
        <>
          <button
            className="carousel__control carousel__control--previous"
            type="button"
            onClick={showPrevious}
            aria-label="Show previous image"
          >
            &#10094;
          </button>
          <button
            className="carousel__control carousel__control--next"
            type="button"
            onClick={showNext}
            aria-label="Show next image"
          >
            &#10095;
          </button>
        </>
      )}
      {href && linkLabel && (
        <a
          className="carousel__college-link"
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${linkLabel} (opens in a new tab)`}
        >
          {linkLabel}
          <span aria-hidden="true"> ↗</span>
        </a>
      )}
    </section>
  );
};

export default Carousel;
