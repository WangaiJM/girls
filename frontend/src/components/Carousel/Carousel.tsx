import "./carousel.scss";
import { useEffect, useState } from "react";
import { imageSources, safeHref } from "../../siteContent/contentHelpers";

// The slides and the college button are set in the portal (Website Pages → Home).
type CarouselProps = {
  slides: { image: string; alt: string }[];
  linkLabel: string;
  linkUrl: string;
};

const Carousel = ({ slides, linkLabel, linkUrl }: CarouselProps) => {
  const [index, setIndex] = useState(0);
  // Slides whose picture has arrived (or failed), by position.
  const [loaded, setLoaded] = useState<number[]>([]);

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

  // Only the slide on screen is downloaded at first, then the one after it, so visitors who
  // don't stay for the whole slideshow don't pay for every picture.
  const next = (current + 1) % slides.length;
  const shouldLoad = (i: number) => i === current || loaded.includes(i) || (i === next && loaded.includes(current));
  const markLoaded = (i: number) => setLoaded((list) => (list.includes(i) ? list : [...list, i]));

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
          <img
            key={i}
            {...(shouldLoad(i) ? imageSources(slide.image, "100vw") : {})}
            alt={slide.alt}
            onLoad={() => markLoaded(i)}
            onError={() => markLoaded(i)}
          />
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
