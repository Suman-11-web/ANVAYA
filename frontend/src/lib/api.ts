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

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  const refresh = localStorage.getItem("anvaya_refresh_token");
  if (!refresh) return null;

  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch(apiUrl("/api/v1/auth/token/refresh/"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refresh }),
        });
        if (!res.ok) return null;
        const data = await res.json();
        if (data?.access) {
          localStorage.setItem("anvaya_access_token", data.access);
          if (data.refresh) {
            localStorage.setItem("anvaya_refresh_token", data.refresh);
          }
          return String(data.access);
        }
        return null;
      } catch {
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

const NO_WORKSPACE_HEADER_PATHS = [
  "/api/v1/auth/me/",
  "/api/v1/auth/token/refresh/",
  "/api/v1/auth/logout/",
];

export async function apiRequest<T = any>(
  path: string,
  options: {
    method?: string;
    body?: any;
    isFormData?: boolean;
    skipAuth?: boolean;
    skipWorkspaceHeader?: boolean;
    _retried?: boolean;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  if (!options.isFormData) {
    headers["Content-Type"] = "application/json";
  }

  const skipWs =
    options.skipWorkspaceHeader ||
    NO_WORKSPACE_HEADER_PATHS.some((p) => path.startsWith(p));

  if (!options.skipAuth) {
    const token = localStorage.getItem("anvaya_access_token");
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
    if (!skipWs) {
      const wsId = localStorage.getItem("anvaya_workspace_id");
      if (wsId) {
        headers["X-Workspace-ID"] = wsId;
      }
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

  if (
    res.status === 401 &&
    !options.skipAuth &&
    !options._retried &&
    !path.startsWith("/api/v1/auth/token/refresh/")
  ) {
    const newAccess = await refreshAccessToken();
    if (newAccess) {
      return apiRequest<T>(path, { ...options, _retried: true });
    }
  }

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
