// Loads a website page's edited content and fills in the original text for the rest.
// Returns null while loading, so a page doesn't flash its old text before the new one.
// If the server can't be reached (or is slow), the page shows its original text.
import { useEffect, useState } from "react";
import { api } from "../api/client";
import { mergeContent } from "./contentHelpers";
import type { PageValues, SitePage } from "./siteContentTypes";

type Saved = Record<string, unknown>;

// Kept for the visit, so moving between pages doesn't reload them.
const cache = new Map<string, Saved>();
const loading = new Map<string, Promise<Saved>>();

const WAIT_MS = 5000;

function loadPage(id: string) {
  let request = loading.get(id);
  if (!request) {
    request = api<{ content: Saved }>(`/site/pages/${id}`).then((data) => {
      cache.set(id, data.content);
      return data.content;
    });
    request.catch(() => loading.delete(id)); // try again on the next visit
    loading.set(id, request);
  }
  const giveUp = new Promise<Saved>((resolve) => window.setTimeout(() => resolve({}), WAIT_MS));
  return Promise.race([request.catch(() => ({})), giveUp]);
}

// Called by the portal editor after a save, so the public page shows the change straight away.
export function setCachedPage(id: string, content: Saved) {
  cache.set(id, content);
  loading.delete(id);
}

export function usePageContent<T extends PageValues>(page: SitePage<T>): T | null {
  const [saved, setSaved] = useState<Saved | null>(() => cache.get(page.id) ?? null);

  useEffect(() => {
    if (cache.has(page.id)) return;
    let active = true;
    loadPage(page.id).then((content) => {
      if (active) setSaved(content);
    });
    return () => {
      active = false;
    };
  }, [page.id]);

  return saved ? mergeContent(page.defaults, saved) : null;
}
