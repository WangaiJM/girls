import { useEffect, useRef, useState } from "react";
import { backgroundUrl } from "../../siteContent/contentHelpers";

// A wide picture band between sections. Browsers can't lazy-load CSS backgrounds by
// themselves, so the picture is only set once the visitor scrolls near it.
const ParallaxImage = ({ image }: { image: string }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [isNear, setIsNear] = useState(false);

  useEffect(() => {
    if (!ref.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setIsNear(true);
        observer.disconnect();
      },
      // Start a little early, so the picture is usually there when it comes into view.
      { rootMargin: "600px 0px" },
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  // A light blue tint over the chosen picture.
  const style = isNear
    ? { backgroundImage: `linear-gradient(rgb(26 35 126 / 15%), rgb(26 35 126 / 15%)), url("${backgroundUrl(image)}")` }
    : undefined;

  return <div ref={ref} className="parallax" style={style} role="presentation" />;
};

export default ParallaxImage;
