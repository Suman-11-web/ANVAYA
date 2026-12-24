import { create } from "zustand";
import { apiRequest } from "../lib/api";

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  is_superuser: boolean;
  is_staff: boolean;
  totp_enabled: boolean;
  locale: string;
  theme_preference: string;
}

export interface WorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  workspace_type: string;
  organization: string;
  organization_name: string;
  member_count: number;
  user_role: string;
}

export interface ToastItem {
  id: string;
  title: string;
  type: "info" | "success" | "error";
}

interface AppState {
  user: UserProfile | null;
  workspaces: WorkspaceSummary[];
  activeWorkspaceId: string | null;
  capabilities: any | null;
  theme: "light" | "dark";
  locale: string;
  commandOpen: boolean;
  sidebarCollapsed: boolean;
  toasts: ToastItem[];
  initialized: boolean;
  initAuth: () => Promise<void>;
  setSession: (user: UserProfile, tokens: { access: string; refresh: string }, workspaces: WorkspaceSummary[]) => void;
  logout: () => void;
  setActiveWorkspace: (wsId: string) => void;
  toggleTheme: () => void;
  setLocale: (loc: string) => void;
  setCommandOpen: (open: boolean) => void;
  toggleSidebar: () => void;
  addToast: (title: string, type?: "info" | "success" | "error") => void;
  dismissToast: (id: string) => void;
}

function applyThemeClass(theme: "light" | "dark") {
  if (typeof document !== "undefined") {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }
}

const initialTheme = (localStorage.getItem("anvaya_theme") as "light" | "dark") || "dark";
applyThemeClass(initialTheme);

export const useAppStore = create<AppState>((set, get) => ({
  user: null,
  workspaces: [],
  activeWorkspaceId: localStorage.getItem("anvaya_workspace_id"),
  capabilities: null,
  theme: initialTheme,
  locale: localStorage.getItem("anvaya_locale") || "en",
  commandOpen: false,
  sidebarCollapsed: false,
  toasts: [],
  initialized: false,

  initAuth: async () => {
    try {
      const caps = await apiRequest("/api/v1/capabilities/", { skipAuth: true });
      set({ capabilities: caps });
    } catch {
      // Backend might not be reachable yet
    }
    const token = localStorage.getItem("anvaya_access_token");
    if (!token) {
      set({ initialized: true });
      return;
    }
    try {
      const data = await apiRequest("/api/v1/auth/me/");
      const wsList = data.workspaces || [];
      let wsId = localStorage.getItem("anvaya_workspace_id");
      if (!wsId || !wsList.some((w: any) => w.id === wsId)) {
        wsId = wsList[0]?.id || null;
        if (wsId) localStorage.setItem("anvaya_workspace_id", wsId);
      }
      set({ user: data.user, workspaces: wsList, activeWorkspaceId: wsId, initialized: true });
    } catch {
      localStorage.removeItem("anvaya_access_token");
      localStorage.removeItem("anvaya_refresh_token");
      set({ user: null, workspaces: [], initialized: true });
    }
  },

  setSession: (user, tokens, workspaces) => {
    localStorage.setItem("anvaya_access_token", tokens.access);
    localStorage.setItem("anvaya_refresh_token", tokens.refresh);
    const wsId = workspaces[0]?.id || null;
    if (wsId) localStorage.setItem("anvaya_workspace_id", wsId);
    set({ user, workspaces, activeWorkspaceId: wsId, initialized: true });
  },

  logout: () => {
    const refresh = localStorage.getItem("anvaya_refresh_token");
    if (refresh) {
      apiRequest("/api/v1/auth/logout/", { method: "POST", body: { refresh } }).catch(() => {});
    }
    localStorage.removeItem("anvaya_access_token");
    localStorage.removeItem("anvaya_refresh_token");
    localStorage.removeItem("anvaya_workspace_id");
    set({ user: null, workspaces: [], activeWorkspaceId: null });
  },

  setActiveWorkspace: (wsId) => {
    localStorage.setItem("anvaya_workspace_id", wsId);
    set({ activeWorkspaceId: wsId });
  },

  toggleTheme: () => {
    const next = get().theme === "dark" ? "light" : "dark";
    localStorage.setItem("anvaya_theme", next);
    applyThemeClass(next);
    set({ theme: next });
  },

  setLocale: (loc) => {
    localStorage.setItem("anvaya_locale", loc);
    set({ locale: loc });
  },

  setCommandOpen: (open) => set({ commandOpen: open }),
  toggleSidebar: () => set({ sidebarCollapsed: !get().sidebarCollapsed }),

  addToast: (title, type = "info") => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    set((s) => ({ toasts: [...s.toasts, { id, title, type }] }));
    setTimeout(() => get().dismissToast(id), 4000);
  },

  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));
