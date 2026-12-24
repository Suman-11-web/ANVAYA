/**
 * Typed REST API client for ANVAYA (अन्वय).
 * Reads VITE_API_BASE_URL for Vercel Free -> PythonAnywhere Free deployment,
 * falling back to same-origin /api/v1 proxy during local Vite development.
 */
const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");

export function apiUrl(path: string): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE}${clean}`;
}

function formatApiError(status: number, data: any): string {
  if (typeof data === "string" && data.trim()) return data;
  if (data?.detail) return String(data.detail);
  if (data && typeof data === "object") {
    const parts = Object.entries(data).map(([k, v]) => {
      const msg = Array.isArray(v) ? v.join(", ") : String(v);
      return `${k}: ${msg}`;
    });
    if (parts.length > 0) return parts.join(" · ");
  }
  return `Request failed (${status})`;
}

export class ApiError extends Error {
  status: number;
  data: any;
  constructor(status: number, data: any) {
    super(formatApiError(status, data));
    this.status = status;
    this.data = data;
  }
}

export async function apiRequest<T = any>(
  path: string,
  options: {
    method?: string;
    body?: any;
    isFormData?: boolean;
    skipAuth?: boolean;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  if (!options.isFormData) {
    headers["Content-Type"] = "application/json";
  }

  if (!options.skipAuth) {
    const token = localStorage.getItem("anvaya_access_token");
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
    const wsId = localStorage.getItem("anvaya_workspace_id");
    if (wsId) {
      headers["X-Workspace-ID"] = wsId;
    }
  }

  const res = await fetch(apiUrl(path), {
    method: options.method || "GET",
    headers,
    body: options.body
      ? options.isFormData
        ? options.body
        : JSON.stringify(options.body)
      : undefined,
  });

  if (res.status === 204) {
    return undefined as T;
  }

  const ct = res.headers.get("content-type") || "";
  const data = ct.includes("application/json") ? await res.json() : await res.text();

  if (!res.ok) {
    throw new ApiError(res.status, data);
  }
  return data as T;
}
