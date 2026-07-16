import { API_URL } from "./config";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function parseResponse<T>(response: Response): Promise<T> {
  const contentType = response.headers.get("content-type");
  const isJson = contentType?.includes("application/json");
  const body = isJson ? await response.json() : await response.text();

  if (!response.ok) {
    const message =
      typeof body === "string"
        ? body
        : (body as { message?: string }).message ?? "Falha na comunicação com API";
    throw new ApiError(message, response.status);
  }

  return body as T;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  _session?: string | null
): Promise<T> {
  const headers = new Headers(options.headers ?? {});
  const hasBody = options.body !== undefined && options.body !== null;

  if (!headers.has("Content-Type") && hasBody && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  if (hasBody && typeof document !== "undefined") {
    const csrfToken = document.cookie
      .split("; ")
      .find((entry) => entry.startsWith("csrf-token="))
      ?.split("=")[1];
    if (csrfToken) headers.set("X-CSRF-Token", decodeURIComponent(csrfToken));
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
    credentials: "include"
  });

  return parseResponse<T>(response);
}

export async function apiDownload(
  path: string,
  _session: string,
  fileName: string
): Promise<void> {
  const response = await fetch(`${API_URL}${path}`, { credentials: "include" });

  if (!response.ok) {
    const error = await response.text();
    throw new ApiError(error || "Falha ao baixar arquivo", response.status);
  }

  const blob = await response.blob();
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
}
