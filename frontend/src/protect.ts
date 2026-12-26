// Discourages casual visitors from inspecting the website and the portal: no right-click menu, and no
// shortcuts for the developer tools, View source or Save page. It can't stop a determined person
// (the browser's own menu still opens them), so nothing secret may ever be in the website's code.
// Copying and printing stay allowed: parents copy phone numbers, and staff print receipts and report cards.

const isFormField = (el: EventTarget | null) => el instanceof Element && !!el.closest("input, textarea");

export function enableProtection() {
  if (import.meta.env.DEV) return; // developers need the tools

  document.addEventListener("contextmenu", (e) => {
    // On phones a long press selects text, so it is left alone. Form fields keep their Paste menu.
    const isTouch = (e as PointerEvent).pointerType === "touch";
    if (!isTouch && !isFormField(e.target)) e.preventDefault();
  });

  document.addEventListener("keydown", (e) => {
    if (!e.key) return; // autofill can send a keydown without a key
    const key = e.key.toLowerCase();
    const ctrl = e.ctrlKey || e.metaKey;
    const blocked =
      key === "f12" ||
      (ctrl && e.shiftKey && ["i", "j", "c", "k"].includes(key)) || // developer tools
      (e.metaKey && e.altKey && ["i", "j", "c", "u"].includes(e.code.slice(-1).toLowerCase())) || // the same on a Mac
      (ctrl && !e.altKey && ["u", "s"].includes(key)); // view source, save page
    if (blocked) e.preventDefault();
  });
}
