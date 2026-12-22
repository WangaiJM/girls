import { API_BASE } from "../api/client";

// "230 KB" or "1.4 MB", for showing file sizes.
export function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// The address of an announcement's attached file. The backend checks who may open it.
export function announcementFileUrl(id: string) {
  return `${API_BASE}/announcements/files/${id}`;
}

// A gallery photo, or its small copy for grids.
export function galleryPhotoUrl(id: string, size: "thumb" | "full" = "full") {
  return `${API_BASE}/gallery/photos/${id}${size === "thumb" ? "?size=thumb" : ""}`;
}
