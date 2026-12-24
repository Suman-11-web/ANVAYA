import React, { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  Archive,
  CheckSquare,
  Copy,
  ExternalLink,
  LayoutGrid,
  List,
  PauseCircle,
  Plus,
  Rocket,
  RotateCcw,
  Search,
  Square,
  Star,
  Trash2,
} from "lucide-react";
import { apiRequest } from "../../lib/api";
import { Badge, Button, Card, ConfirmDialog, EmptyState, Input, Select, Skeleton } from "../../components/ui/Primitives";
import { PageTransition } from "../../components/ui/Motion";
import { useAppStore } from "../../stores/appStore";

export const FormsListPage: React.FC = () => {
  const [forms, setForms] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "published" | "draft" | "paused" | "archived" | "favorites" | "trashed">("all");
  const [modeFilter, setModeFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"updated" | "title" | "responses" | "views">("updated");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [title, setTitle] = useState("");
  const [mode, setMode] = useState("classic");
  const [searchParams] = useSearchParams();
  const { addToast } = useAppStore();
  const navigate = useNavigate();

  const loadForms = () => {
    setLoading(true);
    const q = filter === "trashed" ? "?trashed=true" : filter === "favorites" ? "?is_favorite=true" : "";
    apiRequest(`/api/v1/forms/${q}`)
      .then((res) => {
        setForms(res.results || res || []);
        setSelectedIds([]);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadForms();
    if (searchParams.get("new") === "1") setShowNew(true);
  }, [filter]);

  const createForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      const created = await apiRequest("/api/v1/forms/", {
        method: "POST",
        body: {
          title,
          experience_mode: mode,
          schema: {
            fields: [
              { key: "full_name", type: "short_text", label: "Full Name", required: true },
              { key: "email", type: "email", label: "Email Address", required: true },
            ],
          },
        },
      });
      addToast("Form created in Anvaya Studio.", "success");
      navigate(`/app/forms/${created.id}`);
    } catch (err: any) {
      addToast(err.message || "Failed to create form", "error");
    }
  };

  const toggleFavorite = async (f: any) => {
    await apiRequest(`/api/v1/forms/${f.id}/`, { method: "PATCH", body: { is_favorite: !f.is_favorite } });
    loadForms();
  };

  const duplicateForm = async (id: string) => {
    await apiRequest(`/api/v1/forms/${id}/duplicate/`, { method: "POST" });
    addToast("Form duplicated.", "success");
    loadForms();
  };

  const trashOrRestore = async (f: any) => {
    await apiRequest(`/api/v1/forms/${f.id}/${f.is_trashed ? "restore" : "trash"}/`, { method: "POST" });
    addToast(f.is_trashed ? "Form restored." : "Form moved to trash.", "info");
    loadForms();
  };

  const runBulkAction = async (action: "publish" | "pause" | "archive" | "trash" | "restore" | "delete") => {
    if (selectedIds.length === 0) return;
    try {
      const res = await apiRequest("/api/v1/forms/bulk_action/", {
        method: "POST",
        body: { action, ids: selectedIds },
      });
      addToast(`Bulk ${action}: ${res.affected_count} form(s) updated.`, "success");
      setConfirmDeleteOpen(false);
      loadForms();
    } catch (err: any) {
      addToast(err.message || "Bulk action failed.", "error");
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const visible = forms
    .filter((f) => {
      if (filter === "published") return f.status === "published" && !f.is_trashed;
      if (filter === "draft") return f.status === "draft" && !f.is_trashed;
      if (filter === "paused") return f.status === "paused" && !f.is_trashed;
      if (filter === "archived") return f.status === "archived" && !f.is_trashed;
      if (filter === "trashed") return f.is_trashed;
      return !f.is_trashed;
    })
    .filter((f) => (modeFilter === "all" ? true : f.experience_mode === modeFilter))
    .filter((f) => f.title.toLowerCase().includes(search.toLowerCase()) || (f.slug || "").toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => {
      if (sortBy === "title") return (a.title || "").localeCompare(b.title || "");
      if (sortBy === "responses") return (b.response_count || 0) - (a.response_count || 0);
      if (sortBy === "views") return (b.views_count || 0) - (a.views_count || 0);
      return new Date(b.updated_at || 0).getTime() - new Date(a.updated_at || 0).getTime();
    });

  const allSelected = visible.length > 0 && visible.every((f) => selectedIds.includes(f.id));

  return (
    <PageTransition className="space-y-5">
      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Permanently delete selected forms?"
        description={`This will permanently delete ${selectedIds.length} form(s) and their responses. This action cannot be undone.`}
        confirmLabel="Delete Permanently"
        danger
        onConfirm={() => runBulkAction("delete")}
        onCancel={() => setConfirmDeleteOpen(false)}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">Anvaya Studio</h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Create, design, publish, version, and simulate intelligent forms across 72 native field types.
          </p>
        </div>
        <Button size="sm" onClick={() => setShowNew(!showNew)}>
          <Plus className="w-3.5 h-3.5" /> New Form
        </Button>
      </div>

      {showNew && (
        <Card className="p-4 border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/30 dark:bg-indigo-950/15">
          <form onSubmit={createForm} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">Form Title</label>
              <Input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Vendor Onboarding & Document Intake"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Experience Mode</label>
              <Select value={mode} onChange={(e) => setMode(e.target.value)}>
                <option value="classic">Traditional Form</option>
                <option value="conversational">Conversational (One-by-one)</option>
                <option value="multi_step">Multi-Step</option>
                <option value="survey">Survey</option>
                <option value="quiz">Quiz / Examination</option>
                <option value="calculator">Interactive Calculator</option>
                <option value="booking">Booking / Appointment</option>
                <option value="voice">Voice-Assisted Form</option>
                <option value="offline">Offline-First Form</option>
              </Select>
            </div>
            <Button type="submit">Create & Open</Button>
          </form>
        </Card>
      )}

      {/* Filter & Search Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "all", label: "All" },
              { id: "published", label: "Published" },
              { id: "draft", label: "Drafts" },
              { id: "paused", label: "Paused" },
              { id: "archived", label: "Archived" },
              { id: "favorites", label: "Favorites" },
              { id: "trashed", label: "Trash" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                filter === tab.id
                  ? "bg-indigo-600 text-white border-indigo-600"
                  : "bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-indigo-400"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-48 sm:w-56">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title or slug..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 focus:outline-none focus:border-indigo-500"
            />
          </div>
          <select
            value={modeFilter}
            onChange={(e) => setModeFilter(e.target.value)}
            aria-label="Filter by mode"
            className="text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2.5 py-1.5"
          >
            <option value="all">All Modes</option>
            <option value="classic">Classic</option>
            <option value="conversational">Conversational</option>
            <option value="multi_step">Multi-Step</option>
            <option value="quiz">Quiz</option>
            <option value="voice">Voice</option>
            <option value="calculator">Calculator</option>
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            aria-label="Sort forms"
            className="text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2.5 py-1.5"
          >
            <option value="updated">Sort: Recently Updated</option>
            <option value="responses">Sort: Most Responses</option>
            <option value="views">Sort: Most Views</option>
            <option value="title">Sort: Title (A-Z)</option>
          </select>
          <div className="flex items-center rounded-lg border border-zinc-200 dark:border-zinc-800 p-0.5 bg-white dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={`p-1.5 rounded-md cursor-pointer ${viewMode === "grid" ? "bg-indigo-50 dark:bg-indigo-950 text-indigo-600" : "text-zinc-400"}`}
              title="Grid view"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`p-1.5 rounded-md cursor-pointer ${viewMode === "table" ? "bg-indigo-50 dark:bg-indigo-950 text-indigo-600" : "text-zinc-400"}`}
              title="Table view"
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <Card className="p-3 border-indigo-300 dark:border-indigo-800 bg-indigo-50/50 dark:bg-indigo-950/30 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-indigo-900 dark:text-indigo-200">
            <span>{selectedIds.length} form(s) selected</span>
            <button onClick={() => setSelectedIds([])} className="text-[11px] underline text-zinc-500 cursor-pointer">
              Clear
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {filter !== "trashed" ? (
              <>
                <Button size="sm" variant="secondary" onClick={() => runBulkAction("publish")}>
                  <Rocket className="w-3.5 h-3.5" /> Publish
                </Button>
                <Button size="sm" variant="secondary" onClick={() => runBulkAction("pause")}>
                  <PauseCircle className="w-3.5 h-3.5" /> Pause
                </Button>
                <Button size="sm" variant="secondary" onClick={() => runBulkAction("archive")}>
                  <Archive className="w-3.5 h-3.5" /> Archive
                </Button>
                <Button size="sm" variant="danger" onClick={() => runBulkAction("trash")}>
                  <Trash2 className="w-3.5 h-3.5" /> Trash
                </Button>
              </>
            ) : (
              <>
                <Button size="sm" variant="secondary" onClick={() => runBulkAction("restore")}>
                  <RotateCcw className="w-3.5 h-3.5" /> Restore
                </Button>
                <Button size="sm" variant="danger" onClick={() => setConfirmDeleteOpen(true)}>
                  <Trash2 className="w-3.5 h-3.5" /> Delete Forever
                </Button>
              </>
            )}
          </div>
        </Card>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <Skeleton key={n} className="h-36" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <EmptyState
          title="No forms found"
          description="Create your first intelligent form with 72 native field types, private file uploads, and conditional logic."
          action={<Button size="sm" onClick={() => setShowNew(true)}>Create Form</Button>}
        />
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {visible.map((f) => {
            const isSel = selectedIds.includes(f.id);
            return (
              <Card
                key={f.id}
                className={`p-4 flex flex-col justify-between transition ${
                  isSel ? "border-indigo-500 ring-1 ring-indigo-500/40" : "hover:border-indigo-400 dark:hover:border-indigo-700"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={() => toggleSelect(f.id)}
                        className="mt-0.5 text-zinc-400 hover:text-indigo-600 cursor-pointer shrink-0"
                        aria-label={`Select ${f.title}`}
                      >
                        {isSel ? <CheckSquare className="w-4 h-4 text-indigo-600" /> : <Square className="w-4 h-4" />}
                      </button>
                      <Link
                        to={`/app/forms/${f.id}`}
                        className="text-sm font-semibold text-zinc-950 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 truncate"
                      >
                        {f.title}
                      </Link>
                    </div>
                    <button onClick={() => toggleFavorite(f)} className="text-zinc-400 hover:text-amber-500 cursor-pointer shrink-0">
                      <Star className={`w-4 h-4 ${f.is_favorite ? "fill-amber-400 text-amber-400" : ""}`} />
                    </button>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    <Badge tone={f.status === "published" ? "green" : f.status === "paused" ? "amber" : "neutral"}>{f.status}</Badge>
                    <Badge tone="indigo">{f.experience_mode}</Badge>
                    <Badge>{f.field_count} fields</Badge>
                    <Badge>{f.response_count} responses</Badge>
                  </div>
                </div>
                <div className="mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between text-xs">
                  <Link to={`/app/forms/${f.id}`} className="font-medium text-indigo-600 dark:text-indigo-400 hover:underline">
                    Open Studio →
                  </Link>
                  <div className="flex items-center gap-1.5">
                    {f.status === "published" && (
                      <a
                        href={`/f/${f.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                        title="Open Public Link"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                    <button
                      onClick={() => duplicateForm(f.id)}
                      className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
                      title="Duplicate"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => trashOrRestore(f)}
                      className="p-1 text-zinc-400 hover:text-rose-500 cursor-pointer"
                      title={f.is_trashed ? "Restore" : "Trash"}
                    >
                      {f.is_trashed ? <RotateCcw className="w-3.5 h-3.5" /> : <Trash2 className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-zinc-50 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 text-zinc-500">
                <tr>
                  <th className="p-3 w-8">
                    <button
                      type="button"
                      onClick={() => setSelectedIds(allSelected ? [] : visible.map((f) => f.id))}
                      className="text-zinc-400 hover:text-indigo-600 cursor-pointer"
                    >
                      {allSelected ? <CheckSquare className="w-4 h-4 text-indigo-600" /> : <Square className="w-4 h-4" />}
                    </button>
                  </th>
                  <th className="p-3 font-medium">Title</th>
                  <th className="p-3 font-medium">Status</th>
                  <th className="p-3 font-medium">Mode</th>
                  <th className="p-3 font-medium">Fields</th>
                  <th className="p-3 font-medium">Responses</th>
                  <th className="p-3 font-medium">Views</th>
                  <th className="p-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                {visible.map((f) => {
                  const isSel = selectedIds.includes(f.id);
                  return (
                    <tr key={f.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40">
                      <td className="p-3">
                        <button type="button" onClick={() => toggleSelect(f.id)} className="text-zinc-400 hover:text-indigo-600 cursor-pointer">
                          {isSel ? <CheckSquare className="w-4 h-4 text-indigo-600" /> : <Square className="w-4 h-4" />}
                        </button>
                      </td>
                      <td className="p-3 font-semibold">
                        <Link to={`/app/forms/${f.id}`} className="hover:text-indigo-600">{f.title}</Link>
                      </td>
                      <td className="p-3"><Badge tone={f.status === "published" ? "green" : f.status === "paused" ? "amber" : "neutral"}>{f.status}</Badge></td>
                      <td className="p-3 text-zinc-500">{f.experience_mode}</td>
                      <td className="p-3">{f.field_count}</td>
                      <td className="p-3">{f.response_count}</td>
                      <td className="p-3">{f.views_count}</td>
                      <td className="p-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Link to={`/app/forms/${f.id}`} className="text-indigo-600 font-medium hover:underline mr-2">Edit</Link>
                          <button onClick={() => duplicateForm(f.id)} className="p-1 text-zinc-400 hover:text-zinc-900 cursor-pointer"><Copy className="w-3.5 h-3.5" /></button>
                          <button onClick={() => trashOrRestore(f)} className="p-1 text-zinc-400 hover:text-rose-500 cursor-pointer">
                            {f.is_trashed ? <RotateCcw className="w-3.5 h-3.5" /> : <Trash2 className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </PageTransition>
  );
};
