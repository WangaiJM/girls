// Puts the logo admins chose (Website Pages → Header & Footer) on the browser tab.
// index.html starts with a square icon made from the original logo (npm run images:shrink),
// which stays when the logo hasn't been changed.
import { useEffect } from "react";
import { mediaUrl } from "./contentHelpers";
import { sitePage } from "./pages/sitePage";
import { usePageContent } from "./usePageContent";

export function useSiteIcon() {
  const c = usePageContent(sitePage);
  const logo = c?.logo;

  useEffect(() => {
    if (!logo || !logo.startsWith("media:")) return;
    const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (icon) {
      icon.removeAttribute("type"); // the uploaded picture may be a JPG or a PNG
      icon.href = mediaUrl(logo);
    }
  }, [logo]);
}
