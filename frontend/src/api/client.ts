// Small helper for calling the backend API.
// Usage: const data = await api<{ users: User[] }>("/users");
//        await api("/auth/login", { method: "POST", body: { login, password } });

const API_BASE = import.meta.env.VITE_API_URL ?? "/api";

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
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: options.method ?? "GET",
      credentials: "include", // send the login cookie
      headers: options.body ? { "Content-Type": "application/json" } : undefined,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiRequestError(0, "Cannot reach the server. Check your connection and try again.");
  }

  const data = await response.json().catch(() => ({}));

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
