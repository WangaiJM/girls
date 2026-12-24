// Small helper for calling the backend API.
// Usage: const data = await api<{ users: User[] }>("/users");
//        await api("/auth/login", { method: "POST", body: { login, password } });

export const API_BASE = import.meta.env.VITE_API_URL ?? "/api";

export class ApiRequestError extends Error {
  status: number;
  details: { field: string; message: string }[];

  constructor(status: number, message: string, details: { field: string; message: string }[] = []) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

type ApiOptions = {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
};

export async function api<T = unknown>(path: string, options: ApiOptions = {}): Promise<T> {
  return send<T>(path, {
    method: options.method ?? "GET",
    headers: options.body ? { "Content-Type": "application/json" } : undefined,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
}

// Sends a file as the request body (e.g. a picture for the website), with its own type.
// Usage: await uploadFile<{ media: Media }>(`/media?name=${encodeURIComponent(file.name)}`, file);
export async function uploadFile<T = unknown>(path: string, file: Blob): Promise<T> {
  return send<T>(path, { method: "POST", headers: { "Content-Type": file.type }, body: file });
}

// Downloads a file the server makes (e.g. a report card PDF) under the name the server gives it.
// Errors come back as JSON like any other call, so they show as normal messages.
export async function downloadApiFile(path: string): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, { credentials: "include" });
  } catch {
    throw new ApiRequestError(0, "Cannot reach the server. Check your connection and try again.");
  }
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new ApiRequestError(response.status, data.error ?? "The file could not be made. Please try again.");
  }

  const name = /filename="([^"]+)"/.exec(response.headers.get("Content-Disposition") ?? "")?.[1] ?? "download";
  const link = document.createElement("a");
  link.href = URL.createObjectURL(await response.blob());
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
}

async function send<T>(path: string, init: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, { ...init, credentials: "include" }); // send the login cookie
  } catch {
    throw new ApiRequestError(0, "Cannot reach the server. Check your connection and try again.");
  }

  const data = await response.json().catch(() => ({}));

  // The portal was closed for maintenance: pages showing it check again at once.
  if (response.status === 503 && data.maintenance) window.dispatchEvent(new Event("portal-maintenance")); // MAINTENANCE_EVENT

  // 502/503/504 come from the proxy or host when the backend itself is down.
  if ([502, 503, 504].includes(response.status) && !data.error) {
    throw new ApiRequestError(
      response.status,
      "The school server is not responding right now. Please try again in a few minutes.",
    );
  }

  if (!response.ok) {
    throw new ApiRequestError(
      response.status,
      data.error ?? "Something went wrong. Please try again.",
      data.details ?? [],
    );
  }

  return data as T;
}
