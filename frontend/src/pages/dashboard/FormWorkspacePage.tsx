import React, { useEffect, useRef, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy, useSortable, arrayMove } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BarChart3,
  Beaker,
  CheckCircle2,
  CloudOff,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FlaskConical,
  GitBranch,
  GripVertical,
  Layers,
  Loader2,
  MessageSquare,
  Monitor,
  Plus,
  Redo2,
  Rocket,
  Save,
  Share2,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
  Undo2,
} from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip } from "recharts";
import { apiRequest, apiUrl } from "../../lib/api";
import { getFieldSpec, type FieldSpec } from "../../lib/fieldSpecs";
import {
  getFieldGridColClass,
  resolveFieldDesign,
  type FieldDesignConfig,
  type GlobalFormTheme,
  type ViewportMode,
} from "../../lib/fieldDesignEngine";
import { Badge, Button, Card, Input, Select } from "../../components/ui/Primitives";
import { useAppStore } from "../../stores/appStore";
import { FieldRenderer, FormFieldSchema } from "../../components/forms/FieldRenderer";
import { FieldLibraryPanel } from "../../components/studio/FieldLibraryPanel";
import { FieldInspectorPanel } from "../../components/studio/FieldInspectorPanel";

const UPLOAD_TYPES = new Set([
  "file_upload",
  "multi_file_upload",
  "document_upload",
  "image_upload",
  "audio_recording",
  "video_upload",
]);

const SortableVisualFieldCard: React.FC<{
  field: FormFieldSchema;
  index: number;
  total: number;
  selected: boolean;
  showKeys: boolean;
  hasLogic: boolean;
  formTheme: GlobalFormTheme;
  viewport: ViewportMode;
  previewValue: any;
  allPreviewValues: Record<string, any>;
  onPreviewChange: (val: any) => void;
  onInlineLabelChange: (label: string) => void;
  onSelect: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}> = ({
  field,
  index,
  total,
  selected,
  showKeys,
  hasLogic,
  formTheme,
  viewport,
  previewValue,
  allPreviewValues,
  onPreviewChange,
  onInlineLabelChange,
  onSelect,
  onMoveUp,
  onMoveDown,
  onDuplicate,
  onDelete,
}) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: field.key });
  const [editingLabel, setEditingLabel] = useState(false);
  const style = { transform: CSS.Transform.toString(transform), transition };
  const resolved = resolveFieldDesign(field, formTheme, getFieldSpec(field.type).defaultDesign, viewport);
  const gridColClass = getFieldGridColClass(resolved.width || field.width);

  return (
    <div
      ref={setNodeRef}
      style={style}
      onClick={onSelect}
      data-testid={`canvas-field-${field.key}`}
      className={`group relative rounded-xl border p-4 transition-all cursor-pointer ${gridColClass} ${
        selected
          ? "border-indigo-500 ring-2 ring-indigo-500/20 bg-white dark:bg-zinc-900 shadow-sm"
          : "border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 hover:border-indigo-300 dark:hover:border-indigo-800"
      } ${isDragging ? "opacity-60 shadow-xl z-20" : ""}`}
    >
      {/* Top Action Bar */}
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
          <button
            type="button"
            {...attributes}
            {...listeners}
            onClick={(e) => e.stopPropagation()}
            className="p-1 rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-grab"
            title="Drag to reorder"
          >
            <GripVertical className="w-3.5 h-3.5" />
          </button>
          <span className="text-[10px] font-medium uppercase tracking-wider px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400">
            {field.type.replace(/_/g, " ")}
          </span>
          {field.required && (
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400">
              Required
            </span>
          )}
          {hasLogic && (
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300">
              Logic
            </span>
          )}
          {showKeys && (
            <span className="text-[10px] font-mono text-indigo-600 dark:text-indigo-400 truncate">
              {field.key}
            </span>
          )}
        </div>

        <div className="flex items-center gap-0.5 opacity-80 group-hover:opacity-100 transition shrink-0">
          <button
            type="button"
            disabled={index === 0}
            onClick={(e) => {
              e.stopPropagation();
              onMoveUp();
            }}
            className="p-1 rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 cursor-pointer"
            title="Move up"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={index === total - 1}
            onClick={(e) => {
              e.stopPropagation();
              onMoveDown();
            }}
            className="p-1 rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 cursor-pointer"
            title="Move down"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDuplicate();
            }}
            className="p-1 rounded text-zinc-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 cursor-pointer"
            title="Duplicate field"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            className="p-1 rounded text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
            title="Delete field (runs impact check)"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Quick Inline Label Editor (double-click to edit) */}
      {editingLabel && (
        <div className="mb-2" onClick={(e) => e.stopPropagation()}>
          <input
            autoFocus
            type="text"
            value={field.label}
            onChange={(e) => onInlineLabelChange(e.target.value)}
            onBlur={() => setEditingLabel(false)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === "Escape") setEditingLabel(false);
            }}
            className="w-full px-2 py-1 text-xs font-medium rounded-lg border border-indigo-400 bg-indigo-50/40 dark:bg-indigo-950/30 text-zinc-900 dark:text-white focus:outline-none"
          />
        </div>
      )}

      {/* Live Interactive Field Preview */}
      <div
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          setEditingLabel(true);
        }}
      >
        <FieldRenderer
          field={field}
          value={previewValue}
          allAnswers={allPreviewValues}
          onChange={onPreviewChange}
          mode="studio"
          formTheme={formTheme}
          viewport={viewport}
          accentColor={formTheme.accent}
          inputRadius={formTheme.radius}
        />
      </div>
    </div>
  );
};

export const FormWorkspacePage: React.FC = () => {
  const params = useParams<{ id?: string; formId?: string }>();
  const id = params.id || params.formId;
  const [form, setForm] = useState<any>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<"edit" | "logic" | "publish" | "responses" | "analytics" | "versions" | "simulation" | "experiments" | "comments">("edit");
  const [fields, setFields] = useState<FormFieldSchema[]>([]);
  const [history, setHistory] = useState<FormFieldSchema[][]>([]);
  const [future, setFuture] = useState<FormFieldSchema[][]>([]);
  const [logicRules, setLogicRules] = useState<any[]>([]);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [recentTypes, setRecentTypes] = useState<string[]>(["short_text", "email", "file_upload", "document_upload", "star_rating"]);
  const [deviceView, setDeviceView] = useState<ViewportMode>("desktop");
  const [showKeys, setShowKeys] = useState(false);
  const [previewValues, setPreviewValues] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [autosaveStatus, setAutosaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [autosaveError, setAutosaveError] = useState<string | null>(null);
  const [copiedDesign, setCopiedDesign] = useState<Partial<FieldDesignConfig> | null>(null);
  const [isDragOverCanvas, setIsDragOverCanvas] = useState(false);
  const hasLoadedRef = useRef(false);
  const autosaveTimerRef = useRef<number | null>(null);

  // Sub-tab data states
  const [qrData, setQrData] = useState<any>(null);
  const [responses, setResponses] = useState<any[]>([]);
  const [analytics, setAnalytics] = useState<any>(null);
  const [versions, setVersions] = useState<any[]>([]);
  const [diffResult, setDiffResult] = useState<any>(null);
  const [simulations, setSimulations] = useState<any[]>([]);
  const [experiments, setExperiments] = useState<any[]>([]);
  const [comments, setComments] = useState<any[]>([]);
  const [commentBody, setCommentBody] = useState("");
  const [impactReport, setImpactReport] = useState<any>(null);
  const [architectPrompt, setArchitectPrompt] = useState("");
  const [architectDiff, setArchitectDiff] = useState<any>(null);
  const [logicTestAnswers, setLogicTestAnswers] = useState<Record<string, any>>({});
  const [logicDebugResult, setLogicDebugResult] = useState<any>(null);
  const [runningLogicDebug, setRunningLogicDebug] = useState(false);
  const [oneTimeLinks, setOneTimeLinks] = useState<any[]>([]);
  const [oneTimeCount, setOneTimeCount] = useState(3);
  const [creatingLinks, setCreatingLinks] = useState(false);
  const [respSearch, setRespSearch] = useState("");
  const [respStatusFilter, setRespStatusFilter] = useState("all");
  const [respNoteEditing, setRespNoteEditing] = useState<string | null>(null);
  const [respNoteText, setRespNoteText] = useState("");
  const { addToast } = useAppStore();

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  const commitFields = (next: FormFieldSchema[]) => {
    setHistory((h) => [...h.slice(-19), fields]);
    setFuture([]);
    setFields(next);
  };

  const undo = () => {
    if (!history.length) return;
    const prev = history[history.length - 1];
    setFuture((f) => [fields, ...f]);
    setHistory((h) => h.slice(0, -1));
    setFields(prev);
  };

  const redo = () => {
    if (!future.length) return;
    const next = future[0];
    setHistory((h) => [...h, fields]);
    setFuture((f) => f.slice(1));
    setFields(next);
  };

  const loadForm = async () => {
    if (!id) {
      setLoadError("Missing form ID in URL.");
      return;
    }
    setLoadError(null);
    const data = await apiRequest(`/api/v1/forms/${id}/`);
    setForm(data);
    setFields(data.schema?.fields || []);
    setLogicRules(data.logic_rules || []);
  };

  useEffect(() => {
    loadForm().catch((err: any) => {
      setLoadError(err?.message || "Failed to load form.");
    });
  }, [id]);

  const loadResponses = async (searchVal = respSearch, statusVal = respStatusFilter) => {
    if (!id) return;
    const qs = new URLSearchParams();
    if (searchVal.trim()) qs.set("search", searchVal.trim());
    if (statusVal && statusVal !== "all") qs.set("status", statusVal);
    const qStr = qs.toString() ? `?${qs.toString()}` : "";
    const data = await apiRequest(`/api/v1/forms/${id}/responses/${qStr}`);
    setResponses(Array.isArray(data) ? data : data.results || []);
  };

  const exportResponses = async (fmt: "csv" | "xlsx" | "json") => {
    if (!form) return;
    try {
      const token = localStorage.getItem("anvaya_access_token");
      const wsId = localStorage.getItem("anvaya_workspace_id");
      const res = await fetch(apiUrl(`/api/v1/forms/${form.id}/export_csv/?export_format=${fmt}`), {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(wsId ? { "X-Workspace-ID": wsId } : {}),
        },
      });
      if (!res.ok) throw new Error("Export failed.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${form.slug || "responses"}.${fmt}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      addToast(err?.message || "Failed to export responses.", "error");
    }
  };

  const runLogicDebugger = async () => {
    if (!form) return;
    setRunningLogicDebug(true);
    try {
      const res = await apiRequest(`/api/v1/forms/${form.id}/debug_logic/`, {
        method: "POST",
        body: { answers: logicTestAnswers },
      });
      setLogicDebugResult(res);
    } catch (err: any) {
      addToast(err?.message || "Logic debug failed.", "error");
    } finally {
      setRunningLogicDebug(false);
    }
  };

  const createOneTimeTokens = async () => {
    if (!form) return;
    setCreatingLinks(true);
    try {
      const res = await apiRequest(`/api/v1/forms/${form.id}/one_time_links/`, {
        method: "POST",
        body: { count: oneTimeCount },
      });
      const created = res.tokens || [];
      setOneTimeLinks((prev) => [...created, ...prev]);
      addToast(`Generated ${created.length} single-use invite link(s).`, "success");
    } catch (err: any) {
      addToast(err?.message || "Failed to generate invite links.", "error");
    } finally {
      setCreatingLinks(false);
    }
  };

  useEffect(() => {
    if (!id) return;
    if (tab === "publish") {
      apiRequest(`/api/v1/forms/${id}/qr/?base_url=${encodeURIComponent(window.location.origin)}`).then(setQrData).catch(() => {});
      apiRequest(`/api/v1/forms/${id}/one_time_links/`).then((d) => setOneTimeLinks(d.tokens || [])).catch(() => {});
    }
    if (tab === "responses") loadResponses().catch(() => {});
    if (tab === "analytics") apiRequest(`/api/v1/forms/${id}/analytics/`).then(setAnalytics).catch(() => {});
    if (tab === "versions") apiRequest(`/api/v1/forms/${id}/versions/`).then(setVersions).catch(() => {});
    if (tab === "simulation") apiRequest(`/api/v1/forms/${id}/simulations/`).then(setSimulations).catch(() => {});
    if (tab === "experiments") apiRequest(`/api/v1/forms/${id}/experiments/`).then(setExperiments).catch(() => {});
    if (tab === "comments") apiRequest(`/api/v1/forms/${id}/comments/`).then(setComments).catch(() => {});
  }, [tab, id]);

  const formTheme = {
    accent: form?.theme?.accent || "#4f46e5",
    bg: form?.theme?.bg || "#f8fafc",
    radius: form?.theme?.radius || "0.75rem",
    font: form?.theme?.font || "Inter",
    width: form?.theme?.width || "medium",
    showProgress: form?.theme?.showProgress !== false,
  };

  const updateTheme = (patch: Record<string, any>) => {
    setForm((prev: any) => ({ ...prev, theme: { ...(prev?.theme || {}), ...patch } }));
  };

  const updateSettings = (patch: Record<string, any>) => {
    setForm((prev: any) => ({ ...prev, settings: { ...(prev?.settings || {}), ...patch } }));
  };

  const saveForm = async (overrideFields?: FormFieldSchema[], overrideLogic?: any[], silent = false) => {
    if (!form) return;
    setSaving(true);
    setAutosaveStatus("saving");
    setAutosaveError(null);
    try {
      const updated = await apiRequest(`/api/v1/forms/${form.id}/`, {
        method: "PATCH",
        body: {
          title: form.title,
          description: form.description,
          experience_mode: form.experience_mode,
          access_mode: form.access_mode,
          submission_limit: form.submission_limit ?? null,
          ...(form.settings?.access_password ? { access_password: form.settings.access_password } : {}),
          offline_enabled: form.offline_enabled,
          voice_enabled: form.voice_enabled,
          theme: form.theme || {},
          settings: form.settings || {},
          schema: { ...(form.schema || {}), fields: overrideFields ?? fields },
          logic_rules: overrideLogic ?? logicRules,
          expected_revision: form.revision,
        },
      });
      setForm(updated);
      setAutosaveStatus("saved");
      if (!silent) addToast(`Saved (rev ${updated.revision}).`, "success");
    } catch (err: any) {
      setAutosaveStatus("error");
      setAutosaveError(err?.message || "Autosave failed");
      if (!silent) addToast(err.message || "Save failed", "error");
    } finally {
      setSaving(false);
    }
  };

  // Debounced autosave for Studio editor edits
  useEffect(() => {
    if (!form) return;
    if (!hasLoadedRef.current) {
      hasLoadedRef.current = true;
      return;
    }
    if (tab !== "edit") return;
    if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = window.setTimeout(() => {
      saveForm(fields, logicRules, true);
    }, 1800);
    return () => {
      if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    };
  }, [fields, form?.theme]);

  const publishForm = async () => {
    await saveForm();
    const res = await apiRequest(`/api/v1/forms/${form.id}/publish/`, { method: "POST", body: {} });
    setForm(res.form);
    addToast(`Published live at /f/${res.form.slug}`, "success");
  };

  const addFieldFromSpec = (spec: FieldSpec) => {
    let idx = fields.length + 1;
    let key = `${spec.type}_${idx}`;
    while (fields.some((f) => f.key === key)) {
      idx += 1;
      key = `${spec.type}_${idx}`;
    }
    const newField: FormFieldSchema = {
      key,
      type: spec.type,
      label: spec.label,
      required: false,
      width: (spec.defaultDesign?.width as any) || "full",
      ...(UPLOAD_TYPES.has(spec.type) ? { max_size_mb: 10, multiple: spec.type === "multi_file_upload" } : {}),
      ...(spec.defaultConfig || {}),
      design: {
        inherit_theme: true,
        ...(spec.defaultDesign || {}),
      },
    };
    commitFields([...fields, newField]);
    setSelectedKey(key);
    setRecentTypes((prev) => [spec.type, ...prev.filter((t) => t !== spec.type)].slice(0, 8));
  };

  const moveField = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= fields.length) return;
    commitFields(arrayMove(fields, index, target));
  };

  const duplicateField = (field: FormFieldSchema) => {
    const key = `${field.type}_${Date.now().toString(36).slice(-4)}`;
    const idx = fields.findIndex((f) => f.key === field.key);
    const copy: FormFieldSchema = {
      ...field,
      key,
      label: `${field.label} (Copy)`,
      design: field.design ? { ...field.design } : undefined,
    };
    const next = [...fields];
    next.splice(idx + 1, 0, copy);
    commitFields(next);
    setSelectedKey(key);
  };

  const requestDeleteField = async (key: string) => {
    try {
      const impact = await apiRequest(`/api/v1/forms/${form.id}/impact_analysis/`, {
        method: "POST",
        body: { field_key: key },
      });
      if (!impact.safe_to_delete) {
        setImpactReport(impact);
        return;
      }
      commitFields(fields.filter((f) => f.key !== key));
      if (selectedKey === key) setSelectedKey(null);
    } catch {
      commitFields(fields.filter((f) => f.key !== key));
    }
  };

  const updateSelectedField = (patch: Partial<FormFieldSchema>) => {
    if (!selectedKey) return;
    setFields((prev) => prev.map((f) => (f.key === selectedKey ? { ...f, ...patch } : f)));
  };

  const updateSelectedFieldDesign = (patch: Partial<FieldDesignConfig>) => {
    if (!selectedKey) return;
    setFields((prev) =>
      prev.map((f) =>
        f.key === selectedKey
          ? {
              ...f,
              ...(patch.width ? { width: patch.width } : {}),
              design: { ...(f.design || {}), ...patch },
            }
          : f
      )
    );
  };

  const resetSelectedField = () => {
    if (!selectedKey) return;
    const target = fields.find((f) => f.key === selectedKey);
    if (!target) return;
    const spec = getFieldSpec(target.type);
    commitFields(
      fields.map((f) =>
        f.key === selectedKey
          ? {
              key: f.key,
              type: f.type,
              label: spec.label,
              required: false,
              width: (spec.defaultDesign?.width as any) || "full",
              ...(spec.defaultConfig || {}),
              design: { inherit_theme: true, ...(spec.defaultDesign || {}) },
            }
          : f
      )
    );
    addToast(`Reset "${target.label}" to defaults.`, "info");
  };

  const resetSelectedFieldDesign = () => {
    if (!selectedKey) return;
    const target = fields.find((f) => f.key === selectedKey);
    if (!target) return;
    const spec = getFieldSpec(target.type);
    commitFields(
      fields.map((f) =>
        f.key === selectedKey
          ? {
              ...f,
              width: (spec.defaultDesign?.width as any) || "full",
              design: { inherit_theme: true, ...(spec.defaultDesign || {}) },
            }
          : f
      )
    );
    addToast("Field design reset to theme defaults.", "info");
  };

  const copySelectedDesign = () => {
    const target = fields.find((f) => f.key === selectedKey);
    if (!target) return;
    setCopiedDesign({ ...(target.design || {}) });
    addToast("Copied field design styles.", "success");
  };

  const pasteDesignToSelected = () => {
    if (!selectedKey || !copiedDesign) return;
    updateSelectedFieldDesign({ ...copiedDesign, inherit_theme: false });
    addToast("Pasted field design styles.", "success");
  };

  const applyDesignToCompatibleFields = () => {
    const source = fields.find((f) => f.key === selectedKey);
    if (!source || !source.design) return;
    const sourceSpec = getFieldSpec(source.type);
    const sharedKeys: (keyof FieldDesignConfig)[] = [
      "font_family",
      "font_size",
      "label_color",
      "input_text_color",
      "background_color",
      "border_color",
      "focus_ring_color",
      "border_radius",
      "border_width",
      "shadow",
      "padding",
      "label_position",
    ];
    const patch: Partial<FieldDesignConfig> = { inherit_theme: false };
    sharedKeys.forEach((k) => {
      if (source.design && source.design[k] !== undefined) {
        (patch as any)[k] = source.design[k];
      }
    });
    commitFields(
      fields.map((f) => {
        const fSpec = getFieldSpec(f.type);
        if (fSpec.hasInput !== sourceSpec.hasInput) return f;
        return { ...f, design: { ...(f.design || {}), ...patch } };
      })
    );
    addToast("Applied design styles to all compatible fields.", "success");
  };

  const downloadPrivateFile = async (fileId: string, filename: string) => {
    try {
      const token = localStorage.getItem("anvaya_access_token");
      const wsId = localStorage.getItem("anvaya_workspace_id");
      const res = await fetch(apiUrl(`/api/v1/forms/${form.id}/files/${fileId}/download/`), {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(wsId ? { "X-Workspace-ID": wsId } : {}),
        },
      });
      if (!res.ok) throw new Error("Download unauthorized or file missing.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      addToast(err?.message || "Failed to download file.", "error");
    }
  };

  const runArchitect = async () => {
    if (!architectPrompt.trim()) return;
    const res = await apiRequest("/api/v1/ai/architect/", {
      method: "POST",
      body: { form_id: form.id, instruction: architectPrompt },
    });
    setArchitectDiff(res);
  };

  const applyArchitectDiff = async () => {
    if (!architectDiff) return;
    const nextFields = architectDiff.proposed_schema.fields;
    const nextLogic = architectDiff.proposed_logic_rules;
    commitFields(nextFields);
    setLogicRules(nextLogic);
    await saveForm(nextFields, nextLogic);
    setArchitectDiff(null);
    setArchitectPrompt("");
  };

  const runSimulation = async (isTwin = false) => {
    const run = await apiRequest(`/api/v1/forms/${form.id}/simulate/`, {
      method: "POST",
      body: { synthetic_count: 25, is_digital_twin: isTwin },
    });
    setSimulations([run, ...simulations]);
    addToast(`Simulation complete: Health ${run.health_score}/100, Coverage ${run.branch_coverage_percent}%`, "success");
  };

  if (loadError) {
    return (
      <Card className="p-6 max-w-lg mx-auto mt-10 space-y-3">
        <div className="text-sm font-semibold text-rose-600 dark:text-rose-400">Could not open form</div>
        <p className="text-xs text-zinc-500">{loadError}</p>
        <div className="flex gap-2">
          <Button size="sm" onClick={() => loadForm().catch((e: any) => setLoadError(e?.message || "Failed to load form."))}>Retry</Button>
          <Link to="/app/forms"><Button size="sm" variant="secondary">Back to Forms</Button></Link>
        </div>
      </Card>
    );
  }
  if (!form) {
    return (
      <div className="flex items-center justify-center h-64 text-sm text-zinc-500 gap-2">
        <span className="w-4 h-4 rounded-full border-2 border-indigo-600 border-t-transparent animate-spin" />
        Loading Anvaya Form Studio...
      </div>
    );
  }

  const selectedField = fields.find((f) => f.key === selectedKey) || null;
  const logicLinkedKeys = new Set<string>();
  logicRules.forEach((r) => {
    (r.when?.conditions || []).forEach((c: any) => c?.field && logicLinkedKeys.add(c.field));
    (r.then || []).forEach((a: any) => a?.target && logicLinkedKeys.add(a.target));
  });

  const TABS = [
    { id: "edit", label: "Studio Editor" },
    { id: "logic", label: `Logic (${logicRules.length})` },
    { id: "publish", label: "Publish & QR" },
    { id: "responses", label: `Responses (${form.response_count})` },
    { id: "analytics", label: "Analytics" },
    { id: "versions", label: "Versions" },
    { id: "simulation", label: "Simulation Lab" },
    { id: "experiments", label: "Experiments" },
    { id: "comments", label: "Comments" },
  ] as const;

  const canvasMaxWidth =
    deviceView === "mobile"
      ? "max-w-[390px]"
      : deviceView === "tablet"
      ? "max-w-[680px]"
      : formTheme.width === "narrow"
      ? "max-w-xl"
      : formTheme.width === "wide"
      ? "max-w-4xl"
      : "max-w-2xl";

  return (
    <div className="space-y-4">
      {/* Studio Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center gap-3 min-w-0">
          <Link to="/app/forms" className="text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-white shrink-0">
            ← Forms
          </Link>
          <Input
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            className="font-semibold text-sm w-56 sm:w-72 py-1.5"
          />
          <Badge tone={form.status === "published" ? "green" : "neutral"}>
            {form.status} · rev {form.revision}
          </Badge>
          {tab === "edit" && autosaveStatus === "saving" && (
            <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400">
              <Loader2 className="w-3 h-3 animate-spin" /> Autosaving...
            </span>
          )}
          {tab === "edit" && autosaveStatus === "saved" && (
            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-3 h-3" /> Saved
            </span>
          )}
          {tab === "edit" && autosaveStatus === "error" && (
            <button
              type="button"
              onClick={() => saveForm()}
              title={autosaveError || "Retry save"}
              className="inline-flex items-center gap-1 text-[11px] text-rose-600 dark:text-rose-400 hover:underline"
            >
              <CloudOff className="w-3 h-3" /> Save failed — Retry
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {tab === "edit" && (
            <div className="hidden sm:flex items-center gap-1 mr-1 pr-2 border-r border-zinc-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={undo}
                disabled={!history.length}
                className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 cursor-pointer"
                title="Undo"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={redo}
                disabled={!future.length}
                className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 cursor-pointer"
                title="Redo"
              >
                <Redo2 className="w-4 h-4" />
              </button>
            </div>
          )}
          {form.status === "published" && (
            <a href={`/f/${form.slug}`} target="_blank" rel="noreferrer">
              <Button size="sm" variant="secondary">
                <ExternalLink className="w-3.5 h-3.5" /> Open Live
              </Button>
            </a>
          )}
          <Button size="sm" variant="secondary" onClick={() => saveForm()} disabled={saving}>
            <Save className="w-3.5 h-3.5" /> {saving ? "Saving..." : "Save"}
          </Button>
          <Button size="sm" onClick={publishForm}>
            <Rocket className="w-3.5 h-3.5" /> Publish
          </Button>
        </div>
      </div>

      {/* Workspace Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-zinc-200 dark:border-zinc-800 pb-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
              tab === t.id
                ? "bg-indigo-600 text-white shadow-xs"
                : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Impact Analysis Warning */}
      {impactReport && (
        <Card className="p-4 border-amber-400 bg-amber-50/70 dark:bg-amber-950/30">
          <div className="flex items-start justify-between gap-3">
            <div className="text-xs space-y-1">
              <div className="font-semibold flex items-center gap-1.5 text-amber-800 dark:text-amber-300">
                <AlertTriangle className="w-4 h-4" /> Dependency Impact Detected for "{impactReport.field_key}"
              </div>
              <p className="text-amber-700 dark:text-amber-400">
                Found {impactReport.total_dependencies} downstream dependency(s): {impactReport.affected_formulas.length} formula(s),{" "}
                {impactReport.affected_logic_rules.length} logic rule(s), {impactReport.affected_data_mappings.length} data mapping(s),{" "}
                {impactReport.affected_workflows.length} workflow(s).
              </p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => setImpactReport(null)}>Cancel</Button>
              <Button
                size="sm"
                variant="danger"
                onClick={() => {
                  commitFields(fields.filter((f) => f.key !== impactReport.field_key));
                  setImpactReport(null);
                }}
              >
                Delete Anyway
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* TAB 1: 3-PANEL VISUAL STUDIO EDITOR */}
      {tab === "edit" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT PANEL: Advanced 72-Field Library */}
          <div className="lg:col-span-3 lg:sticky lg:top-16 h-[82vh]">
            <FieldLibraryPanel recentTypes={recentTypes} onAddField={addFieldFromSpec} />
          </div>

          {/* CENTER PANEL: Live Visual Canvas */}
          <div className="lg:col-span-6 space-y-3">
            {/* Canvas Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
              <div className="flex items-center gap-1">
                {[
                  { id: "desktop" as ViewportMode, icon: Monitor, label: "Desktop" },
                  { id: "tablet" as ViewportMode, icon: Tablet, label: "Tablet" },
                  { id: "mobile" as ViewportMode, icon: Smartphone, label: "Mobile" },
                ].map((d) => {
                  const Icon = d.icon;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setDeviceView(d.id)}
                      className={`p-1.5 rounded-lg text-xs transition cursor-pointer ${
                        deviceView === d.id
                          ? "bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400"
                          : "text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      }`}
                      title={`${d.label} preview`}
                    >
                      <Icon className="w-4 h-4" />
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setShowKeys(!showKeys)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer ${
                    showKeys
                      ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300"
                      : "border-zinc-200 dark:border-zinc-800 text-zinc-500"
                  }`}
                >
                  <Code2 className="w-3 h-3" /> Keys
                </button>
                <span className="text-[11px] text-zinc-400">{fields.length} fields</span>
              </div>
            </div>

            {/* Inline AI Form Architect */}
            <div className="p-3 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200/80 dark:border-indigo-900/50">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 mb-2">
                <Sparkles className="w-3.5 h-3.5" /> AI Form Architect
              </div>
              <div className="flex gap-2">
                <Input
                  value={architectPrompt}
                  onChange={(e) => setArchitectPrompt(e.target.value)}
                  placeholder='e.g. "Add a resume PDF upload, salary slider, and signature"'
                />
                <Button size="sm" onClick={runArchitect}>Preview</Button>
              </div>
              {architectDiff && (
                <div className="mt-3 p-3 rounded-lg bg-white dark:bg-zinc-900 border border-indigo-200 dark:border-indigo-800 text-xs space-y-2">
                  <div className="font-semibold">Proposed Changes:</div>
                  <ul className="list-disc pl-4 space-y-0.5 text-zinc-600 dark:text-zinc-300">
                    {architectDiff.changes_summary.map((c: string) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={applyArchitectDiff}>Apply & Save</Button>
                    <Button size="sm" variant="secondary" onClick={() => setArchitectDiff(null)}>Dismiss</Button>
                  </div>
                </div>
              )}
            </div>

            {/* Visual Form Canvas Surface (supports click-to-add & drag-from-library drop) */}
            <div
              onClick={() => setSelectedKey(null)}
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes("application/anvaya-field-type")) {
                  e.preventDefault();
                  setIsDragOverCanvas(true);
                }
              }}
              onDragLeave={() => setIsDragOverCanvas(false)}
              onDrop={(e) => {
                const fieldType = e.dataTransfer.getData("application/anvaya-field-type");
                setIsDragOverCanvas(false);
                if (fieldType) {
                  e.preventDefault();
                  addFieldFromSpec(getFieldSpec(fieldType));
                }
              }}
              className={`rounded-2xl border bg-dots-subtle p-4 sm:p-6 min-h-[540px] transition ${
                isDragOverCanvas
                  ? "border-indigo-500 ring-2 ring-indigo-500/20"
                  : "border-zinc-200 dark:border-zinc-800"
              }`}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className={`mx-auto transition-all duration-200 rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-sm overflow-hidden ${canvasMaxWidth}`}
                style={{ fontFamily: formTheme.font }}
              >
                {/* Accent Header Bar */}
                <div className="h-2 w-full" style={{ backgroundColor: formTheme.accent }} />
                <div className="p-5 sm:p-7 space-y-5">
                  <div className="space-y-1 border-b border-zinc-100 dark:border-zinc-800/80 pb-4">
                    <input
                      type="text"
                      value={form.title}
                      onChange={(e) => setForm({ ...form, title: e.target.value })}
                      className="w-full text-xl font-semibold bg-transparent text-zinc-950 dark:text-white focus:outline-none"
                      placeholder="Form Title"
                    />
                    <input
                      type="text"
                      value={form.description || ""}
                      onChange={(e) => setForm({ ...form, description: e.target.value })}
                      className="w-full text-xs text-zinc-500 dark:text-zinc-400 bg-transparent focus:outline-none"
                      placeholder="Add a brief description for respondents..."
                    />
                  </div>

                  {fields.length === 0 ? (
                    <div className="py-14 text-center border-2 border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl space-y-2">
                      <Layers className="w-7 h-7 text-zinc-300 dark:text-zinc-700 mx-auto" />
                      <div className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Your form canvas is empty</div>
                      <p className="text-xs text-zinc-500">Click or drag any field from the 72-field library on the left to insert it here.</p>
                    </div>
                  ) : (
                    <DndContext
                      sensors={sensors}
                      collisionDetection={closestCenter}
                      onDragEnd={({ active, over }) => {
                        if (!over || active.id === over.id) return;
                        const oldIdx = fields.findIndex((f) => f.key === active.id);
                        const newIdx = fields.findIndex((f) => f.key === over.id);
                        commitFields(arrayMove(fields, oldIdx, newIdx));
                      }}
                    >
                      <SortableContext items={fields.map((f) => f.key)} strategy={verticalListSortingStrategy}>
                        <div className="grid grid-cols-12 gap-3.5">
                          {fields.map((f, idx) => (
                            <SortableVisualFieldCard
                              key={f.key}
                              field={f}
                              index={idx}
                              total={fields.length}
                              selected={selectedKey === f.key}
                              showKeys={showKeys}
                              hasLogic={logicLinkedKeys.has(f.key)}
                              formTheme={formTheme}
                              viewport={deviceView}
                              previewValue={previewValues[f.key]}
                              allPreviewValues={previewValues}
                              onPreviewChange={(v) => setPreviewValues((prev) => ({ ...prev, [f.key]: v }))}
                              onInlineLabelChange={(label) =>
                                setFields((prev) => prev.map((x) => (x.key === f.key ? { ...x, label } : x)))
                              }
                              onSelect={() => setSelectedKey(f.key)}
                              onMoveUp={() => moveField(idx, -1)}
                              onMoveDown={() => moveField(idx, 1)}
                              onDuplicate={() => duplicateField(f)}
                              onDelete={() => requestDeleteField(f.key)}
                            />
                          ))}
                        </div>
                      </SortableContext>
                    </DndContext>
                  )}

                  <div className="pt-2">
                    <button
                      type="button"
                      disabled
                      className="px-5 py-2.5 text-sm font-medium text-white shadow-xs opacity-90"
                      style={{ backgroundColor: formTheme.accent, borderRadius: formTheme.radius }}
                    >
                      {form.settings?.submit_label || "Submit Response"}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT PANEL: Schema-Driven Field Properties & Design Inspector */}
          <div className="lg:col-span-3 lg:sticky lg:top-16 h-[82vh]">
            <FieldInspectorPanel
              field={selectedField}
              allFields={fields}
              formTheme={formTheme}
              viewport={deviceView}
              onViewportChange={setDeviceView}
              onUpdateField={(patch) => {
                if (patch.key && selectedField && patch.key !== selectedField.key) {
                  setSelectedKey(patch.key);
                }
                updateSelectedField(patch);
              }}
              onUpdateDesign={updateSelectedFieldDesign}
              onResetField={resetSelectedField}
              onResetDesign={resetSelectedFieldDesign}
              onDuplicateField={() => selectedField && duplicateField(selectedField)}
              onUpdateFormTheme={updateTheme}
              copiedDesign={copiedDesign}
              onCopyDesign={copySelectedDesign}
              onPasteDesign={pasteDesignToSelected}
              onApplyDesignToCompatible={applyDesignToCompatibleFields}
              onOpenLogicTab={() => setTab("logic")}
            />
          </div>
        </div>
      )}

      {/* TAB 2: LOGIC BUILDER + DECISION TREE + DEBUGGER */}
      {tab === "logic" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-7 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold">Visual Conditional Logic Engine (AND / OR / NOT)</h2>
                <p className="text-xs text-zinc-500">Show, hide, or dynamically require fields based on respondent answers.</p>
              </div>
              <Button
                size="sm"
                onClick={() =>
                  setLogicRules([
                    ...logicRules,
                    {
                      name: `Rule #${logicRules.length + 1}`,
                      when: { operator: "AND", conditions: [{ field: fields[0]?.key || "", op: "eq", value: "" }] },
                      then: [{ action: "show", target: fields[1]?.key || "" }],
                    },
                  ])
                }
              >
                <Plus className="w-3.5 h-3.5" /> Add Rule
              </Button>
            </div>
            {logicRules.length === 0 ? (
              <div className="py-8 text-center text-xs text-zinc-500 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl">
                No logic rules yet. Click &quot;Add Rule&quot; to build dynamic branching.
              </div>
            ) : (
              logicRules.map((rule, idx) => (
                <div key={idx} className="p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <Input
                      value={rule.name}
                      onChange={(e) => setLogicRules(logicRules.map((r, i) => (i === idx ? { ...r, name: e.target.value } : r)))}
                      className="w-56 font-medium"
                    />
                    <div className="flex items-center gap-2">
                      <Select
                        value={rule.when?.operator || "AND"}
                        onChange={(e) => {
                          const copy = [...logicRules];
                          copy[idx].when.operator = e.target.value;
                          setLogicRules(copy);
                        }}
                      >
                        <option value="AND">AND</option>
                        <option value="OR">OR</option>
                        <option value="NOT">NOT</option>
                      </Select>
                      <Button size="sm" variant="ghost" onClick={() => setLogicRules(logicRules.filter((_, i) => i !== idx))}>Remove</Button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <Select
                      value={rule.when?.conditions?.[0]?.field || ""}
                      onChange={(e) => {
                        const copy = [...logicRules];
                        copy[idx].when.conditions[0].field = e.target.value;
                        setLogicRules(copy);
                      }}
                    >
                      <option value="">When field...</option>
                      {fields.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
                    </Select>
                    <Select
                      value={rule.when?.conditions?.[0]?.op || "eq"}
                      onChange={(e) => {
                        const copy = [...logicRules];
                        copy[idx].when.conditions[0].op = e.target.value;
                        setLogicRules(copy);
                      }}
                    >
                      <option value="eq">equals</option>
                      <option value="neq">not equals</option>
                      <option value="contains">contains</option>
                      <option value="gt">greater than</option>
                      <option value="lt">less than</option>
                      <option value="is_not_empty">is not empty</option>
                    </Select>
                    <Input
                      value={rule.when?.conditions?.[0]?.value || ""}
                      onChange={(e) => {
                        const copy = [...logicRules];
                        copy[idx].when.conditions[0].value = e.target.value;
                        setLogicRules(copy);
                      }}
                      placeholder="Expected value"
                    />
                    <div className="flex gap-1.5">
                      <Select
                        value={rule.then?.[0]?.action || "show"}
                        onChange={(e) => {
                          const copy = [...logicRules];
                          copy[idx].then[0].action = e.target.value;
                          setLogicRules(copy);
                        }}
                      >
                        <option value="show">Show</option>
                        <option value="hide">Hide</option>
                        <option value="require">Require</option>
                      </Select>
                      <Select
                        value={rule.then?.[0]?.target || ""}
                        onChange={(e) => {
                          const copy = [...logicRules];
                          copy[idx].then[0].target = e.target.value;
                          setLogicRules(copy);
                        }}
                      >
                        <option value="">Target...</option>
                        {fields.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
                      </Select>
                    </div>
                  </div>
                </div>
              ))
            )}

            {logicRules.length > 0 && (
              <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">Decision Flow Summary</div>
                <div className="space-y-1.5">
                  {logicRules.map((r, i) => (
                    <div key={i} className="flex flex-wrap items-center gap-1.5 text-xs px-3 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800">
                      <Badge tone="indigo">{r.name || `Rule ${i + 1}`}</Badge>
                      <span className="text-zinc-500">IF</span>
                      <code className="font-mono text-zinc-800 dark:text-zinc-200">{r.when?.conditions?.[0]?.field || "?"}</code>
                      <span className="text-zinc-500">{r.when?.conditions?.[0]?.op || "eq"}</span>
                      <code className="font-mono text-indigo-600 dark:text-indigo-400">&quot;{r.when?.conditions?.[0]?.value || ""}&quot;</code>
                      <span className="text-zinc-500">→</span>
                      <Badge tone="green">{r.then?.[0]?.action || "show"} {r.then?.[0]?.target || "?"}</Badge>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>

          {/* Interactive Logic Debugger */}
          <Card className="lg:col-span-5 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold">Interactive Logic Debugger</h3>
                <p className="text-xs text-zinc-500">Test sample inputs against your rules &amp; AST formulas.</p>
              </div>
              <Button size="sm" onClick={runLogicDebugger} disabled={runningLogicDebug}>
                {runningLogicDebug ? "Testing..." : "Run Debugger"}
              </Button>
            </div>
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {fields.slice(0, 10).map((f) => (
                <div key={f.key} className="grid grid-cols-12 items-center gap-2 text-xs">
                  <span className="col-span-5 truncate text-zinc-600 dark:text-zinc-400" title={f.key}>{f.label}</span>
                  <Input
                    className="col-span-7"
                    value={logicTestAnswers[f.key] ?? ""}
                    onChange={(e) => setLogicTestAnswers((prev) => ({ ...prev, [f.key]: e.target.value }))}
                    placeholder={f.key}
                  />
                </div>
              ))}
            </div>
            {logicDebugResult && (
              <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-2 text-xs">
                <div className="flex flex-wrap gap-1.5">
                  <Badge tone="green">Visible: {logicDebugResult.visible_fields?.length ?? 0}</Badge>
                  <Badge tone="neutral">Hidden: {logicDebugResult.hidden_fields?.length ?? 0}</Badge>
                  <Badge tone="amber">Required: {logicDebugResult.required_fields?.length ?? 0}</Badge>
                </div>
                {Object.keys(logicDebugResult.computed_values || {}).length > 0 && (
                  <div className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400">
                    Formulas: {JSON.stringify(logicDebugResult.computed_values)}
                  </div>
                )}
                <div className="space-y-1 max-h-36 overflow-y-auto">
                  {(logicDebugResult.rule_traces || []).map((t: any, idx: number) => (
                    <div key={idx} className="flex items-center justify-between text-[11px]">
                      <span>{t.name}</span>
                      <Badge tone={t.matched ? "green" : "neutral"}>{t.matched ? "matched" : "skipped"}</Badge>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB 3: PUBLISH, ACCESS CONTROL & ONE-TIME LINKS */}
      {tab === "publish" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-7 p-5 space-y-4">
            <h2 className="text-sm font-semibold flex items-center gap-2"><Share2 className="w-4 h-4 text-indigo-500" /> Public Link, Access &amp; Embeds</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-zinc-500 mb-1">Custom Slug</label>
                <Input
                  value={form.slug || ""}
                  onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") })}
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-500 mb-1">Access Mode</label>
                <Select value={form.access_mode || "public"} onChange={(e) => setForm({ ...form, access_mode: e.target.value })}>
                  <option value="public">Public (Anyone with link)</option>
                  <option value="password">Password Protected</option>
                  <option value="invite_only">One-Time Invite Links Only</option>
                  <option value="private">Private (Workspace Members)</option>
                </Select>
              </div>
            </div>
            {form.access_mode === "password" && (
              <div>
                <label className="block text-xs text-zinc-500 mb-1">Access Password</label>
                <Input
                  type="password"
                  value={form.settings?.access_password || ""}
                  onChange={(e) => updateSettings({ access_password: e.target.value })}
                  placeholder="Enter password required to open form"
                />
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-zinc-500 mb-1">Max Responses Limit (optional)</label>
                <Input
                  type="number"
                  min={1}
                  value={form.submission_limit ?? ""}
                  onChange={(e) => setForm({ ...form, submission_limit: e.target.value ? Number(e.target.value) : null })}
                  placeholder="Unlimited"
                />
              </div>
              <div className="flex items-end">
                <Button size="sm" onClick={() => saveForm()} disabled={saving}>Save Access Settings</Button>
              </div>
            </div>
            <div>
              <label className="block text-xs text-zinc-500 mb-1">Public Form URL</label>
              <div className="flex gap-2">
                <Input readOnly value={`${window.location.origin}/f/${form.slug}`} />
                <Button size="sm" variant="secondary" onClick={() => { navigator.clipboard.writeText(`${window.location.origin}/f/${form.slug}`); addToast("Copied link!", "success"); }}>Copy</Button>
              </div>
            </div>
            <div>
              <label className="block text-xs text-zinc-500 mb-1">Inline Website Embed Snippet</label>
              <pre className="p-3 rounded-lg bg-zinc-950 text-zinc-200 text-[11px] overflow-x-auto">
                {`<iframe src="${window.location.origin}/f/${form.slug}" width="100%" height="680" style="border:0;border-radius:12px;"></iframe>`}
              </pre>
            </div>
          </Card>

          <div className="lg:col-span-5 space-y-5">
            <Card className="p-5 flex flex-col items-center justify-center text-center">
              <h2 className="text-sm font-semibold mb-3">Instant QR Code</h2>
              {qrData?.qr_data_uri ? (
                <img src={qrData.qr_data_uri} alt="Form QR Code" className="w-40 h-40 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white p-2" />
              ) : (
                <p className="text-xs text-zinc-400">Generating QR code...</p>
              )}
            </Card>

            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">One-Time Invite Links</h3>
                <div className="flex items-center gap-1.5">
                  <Input type="number" min={1} max={25} value={oneTimeCount} onChange={(e) => setOneTimeCount(Number(e.target.value || 1))} className="w-16" />
                  <Button size="sm" onClick={createOneTimeTokens} disabled={creatingLinks}>
                    {creatingLinks ? "..." : "Generate"}
                  </Button>
                </div>
              </div>
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {oneTimeLinks.length === 0 ? (
                  <p className="text-xs text-zinc-500">No single-use tokens generated yet.</p>
                ) : (
                  oneTimeLinks.slice(0, 10).map((t) => (
                    <div key={t.id} className="flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800">
                      <code className="font-mono truncate text-[11px]">{t.token}</code>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Badge tone={t.used || t.used_at ? "neutral" : "green"}>{t.used || t.used_at ? "used" : "active"}</Badge>
                        {!(t.used || t.used_at) && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              navigator.clipboard.writeText(`${window.location.origin}/f/${form.slug}?token=${t.token}`);
                              addToast("Copied single-use link!", "success");
                            }}
                          >
                            Copy
                          </Button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 4: RESPONSES WITH SEARCH, REVIEW & EXPORTS */}
      {tab === "responses" && (
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold">Collected Responses ({responses.length})</h2>
              <p className="text-xs text-zinc-500">Uploaded files are stored privately and require workspace authorization to download.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="secondary" onClick={() => exportResponses("csv")}><Download className="w-3.5 h-3.5" /> CSV</Button>
              <Button size="sm" variant="secondary" onClick={() => exportResponses("xlsx")}><Download className="w-3.5 h-3.5" /> XLSX</Button>
              <Button size="sm" variant="secondary" onClick={() => exportResponses("json")}><Download className="w-3.5 h-3.5" /> JSON</Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={respSearch}
              onChange={(e) => setRespSearch(e.target.value)}
              placeholder="Search answers or metadata..."
              className="w-64"
            />
            <Select
              value={respStatusFilter}
              onChange={(e) => {
                setRespStatusFilter(e.target.value);
                loadResponses(respSearch, e.target.value).catch(() => {});
              }}
            >
              <option value="all">All Statuses</option>
              <option value="completed">Completed</option>
              <option value="approved">Approved</option>
              <option value="reviewed">Reviewed</option>
              <option value="flagged">Flagged</option>
              <option value="rejected">Rejected</option>
              <option value="archived">Archived</option>
            </Select>
            <Button size="sm" variant="secondary" onClick={() => loadResponses().catch(() => {})}>Filter</Button>
          </div>

          {responses.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-500">No matching responses found.</div>
          ) : (
            <div className="space-y-3">
              {responses.map((r) => (
                <div key={r.id} className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-900/40 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <Badge tone={r.status === "flagged" ? "amber" : r.status === "reviewed" ? "indigo" : "green"}>{r.status}</Badge>
                      <span className="text-zinc-500">{new Date(r.submitted_at).toLocaleString()}</span>
                      {r.metadata?.note && <span className="text-[11px] text-indigo-600 dark:text-indigo-400">· Note: {r.metadata.note}</span>}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-zinc-500">Integrity: <strong className="text-zinc-800 dark:text-zinc-200">{r.integrity_score}/100</strong></span>
                      <Select
                        value={r.status}
                        onChange={async (e) => {
                          const nextStatus = e.target.value;
                          await apiRequest(`/api/v1/forms/${form.id}/responses/${r.id}/update/`, {
                            method: "PATCH",
                            body: { status: nextStatus },
                          });
                          setResponses((prev) => prev.map((x) => (x.id === r.id ? { ...x, status: nextStatus } : x)));
                          addToast(`Marked ${nextStatus}`, "success");
                        }}
                      >
                        <option value="completed">Completed</option>
                        <option value="approved">Approved</option>
                        <option value="reviewed">Reviewed</option>
                        <option value="flagged">Flagged</option>
                        <option value="rejected">Rejected</option>
                        <option value="archived">Archived</option>
                      </Select>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setRespNoteEditing(respNoteEditing === r.id ? null : r.id);
                          setRespNoteText(r.metadata?.note || "");
                        }}
                      >
                        Note
                      </Button>
                    </div>
                  </div>

                  {respNoteEditing === r.id && (
                    <div className="flex gap-2">
                      <Input
                        value={respNoteText}
                        onChange={(e) => setRespNoteText(e.target.value)}
                        placeholder="Add internal reviewer note..."
                      />
                      <Button
                        size="sm"
                        onClick={async () => {
                          await apiRequest(`/api/v1/forms/${form.id}/responses/${r.id}/update/`, {
                            method: "PATCH",
                            body: { metadata: { note: respNoteText } },
                          });
                          setResponses((prev) =>
                            prev.map((x) => (x.id === r.id ? { ...x, metadata: { ...(x.metadata || {}), note: respNoteText } } : x))
                          );
                          setRespNoteEditing(null);
                          addToast("Note saved.", "success");
                        }}
                      >
                        Save Note
                      </Button>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                    {Object.entries(r.answers || {}).map(([k, v]: [string, any]) => {
                      const isFileObj = v && typeof v === "object" && !Array.isArray(v) && v.file_id;
                      const isFileList = Array.isArray(v) && v.length > 0 && v[0]?.file_id;
                      return (
                        <div key={k} className="p-2.5 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 mb-1">{k}</div>
                          {isFileObj ? (
                            <button
                              type="button"
                              onClick={() => downloadPrivateFile(v.file_id, v.original_name)}
                              className="inline-flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400 font-medium hover:underline cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" /> {v.original_name}
                            </button>
                          ) : isFileList ? (
                            <div className="space-y-1">
                              {v.map((item: any) => (
                                <button
                                  key={item.file_id}
                                  type="button"
                                  onClick={() => downloadPrivateFile(item.file_id, item.original_name)}
                                  className="flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400 font-medium hover:underline cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5" /> {item.original_name}
                                </button>
                              ))}
                            </div>
                          ) : (
                            <div className="text-zinc-800 dark:text-zinc-200 break-words">
                              {typeof v === "object" ? JSON.stringify(v) : String(v ?? "—")}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* TAB 5: ANALYTICS */}
      {tab === "analytics" && analytics && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <Card className="p-4"><div className="text-xs text-zinc-500">Views</div><div className="text-xl font-semibold">{analytics.views}</div></Card>
            <Card className="p-4"><div className="text-xs text-zinc-500">Submissions</div><div className="text-xl font-semibold">{analytics.total_submissions}</div></Card>
            <Card className="p-4"><div className="text-xs text-zinc-500">Completion Rate</div><div className="text-xl font-semibold">{analytics.completion_rate_percent}%</div></Card>
            <Card className="p-4"><div className="text-xs text-zinc-500">Avg Duration</div><div className="text-xl font-semibold">{analytics.avg_completion_seconds}s</div></Card>
          </div>
          <Card className="p-5">
            <h3 className="text-sm font-semibold mb-3 flex items-center gap-2"><BarChart3 className="w-4 h-4 text-indigo-500" /> Submissions Over Time</h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.daily_trend || []}>
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 6: VERSIONS */}
      {tab === "versions" && (
        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold flex items-center gap-2"><GitBranch className="w-4 h-4 text-indigo-500" /> Git-Inspired Form Version Control</h2>
            <Button
              size="sm"
              onClick={async () => {
                await apiRequest(`/api/v1/forms/${form.id}/versions/`, { method: "POST", body: { branch_name: "experiment", commit_message: "Manual snapshot" } });
                setVersions(await apiRequest(`/api/v1/forms/${form.id}/versions/`));
                addToast("Snapshot committed.", "success");
              }}
            >
              Commit Snapshot
            </Button>
          </div>
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {versions.map((v, idx) => (
              <div key={v.id} className="py-3 flex items-center justify-between text-xs">
                <div>
                  <div className="font-medium">
                    <Badge tone="indigo">{v.branch_name}</Badge> v{v.version_number} {v.tag_name && `(${v.tag_name})`} — {v.commit_message}
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-0.5">{v.author_email} · {new Date(v.created_at).toLocaleString()}</div>
                </div>
                <div className="flex gap-2">
                  {idx < versions.length - 1 && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={async () => {
                        const d = await apiRequest(`/api/v1/forms/${form.id}/diff_versions/`, {
                          method: "POST",
                          body: { from_version_id: versions[idx + 1].id, to_version_id: v.id },
                        });
                        setDiffResult(d);
                      }}
                    >
                      Diff vs Prev
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await apiRequest(`/api/v1/forms/${form.id}/rollback/`, { method: "POST", body: { version_id: v.id } });
                      loadForm();
                      addToast(`Rolled back to v${v.version_number}`, "info");
                    }}
                  >
                    Rollback
                  </Button>
                </div>
              </div>
            ))}
          </div>
          {diffResult && (
            <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs">
              <div className="font-semibold mb-1">Version Diff Summary</div>
              <div>Added: {diffResult.fields_added.length} · Removed: {diffResult.fields_removed.length} · Modified: {diffResult.fields_modified.length}</div>
            </div>
          )}
        </Card>
      )}

      {/* TAB 7: SIMULATION LAB */}
      {tab === "simulation" && (
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold flex items-center gap-2"><FlaskConical className="w-4 h-4 text-indigo-500" /> Anvaya Simulation Lab & Digital Twin</h2>
              <p className="text-xs text-zinc-500">Stress-test required rules, calculations, and logic branches in isolation from real responses.</p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => runSimulation(true)}>Run Digital Twin</Button>
              <Button size="sm" onClick={() => runSimulation(false)}>Run 25 Synthetic Tests</Button>
            </div>
          </div>
          <div className="space-y-3">
            {simulations.map((s) => (
              <div key={s.id} className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <div className="font-semibold">{s.is_digital_twin ? "Digital Twin Run" : "Simulation Run"} · {s.synthetic_count} synthetic cases</div>
                  <div className="flex gap-2">
                    <Badge tone={s.health_score >= 80 ? "green" : "amber"}>Health: {s.health_score}/100</Badge>
                    <Badge tone="indigo">Branch Coverage: {s.branch_coverage_percent}%</Badge>
                  </div>
                </div>
                <div className="text-zinc-500">Passed: {s.passed_cases} · Failed: {s.failed_cases} · Issues: {s.issues?.length || 0}</div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* TAB 8: EXPERIMENTS */}
      {tab === "experiments" && (
        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold flex items-center gap-2"><Beaker className="w-4 h-4 text-indigo-500" /> A/B Conversion Experiments</h2>
            <Button
              size="sm"
              onClick={async () => {
                await apiRequest(`/api/v1/forms/${form.id}/experiments/`, {
                  method: "POST",
                  body: { name: `Experiment #${experiments.length + 1}`, status: "running", traffic_split_percent: 50 },
                });
                setExperiments(await apiRequest(`/api/v1/forms/${form.id}/experiments/`));
                addToast("A/B experiment launched.", "success");
              }}
            >
              Launch 50/50 Experiment
            </Button>
          </div>
          {experiments.map((e) => (
            <div key={e.id} className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-xs">
              <div><div className="font-medium">{e.name}</div><div className="text-zinc-400">Variant B traffic: {e.traffic_split_percent}%</div></div>
              <Badge tone={e.status === "running" ? "green" : "neutral"}>{e.status}</Badge>
            </div>
          ))}
        </Card>
      )}

      {/* TAB 9: COMMENTS */}
      {tab === "comments" && (
        <Card className="p-5 space-y-4">
          <h2 className="text-sm font-semibold flex items-center gap-2"><MessageSquare className="w-4 h-4 text-indigo-500" /> Team Collaboration Comments</h2>
          <div className="flex gap-2">
            <Input value={commentBody} onChange={(e) => setCommentBody(e.target.value)} placeholder="Leave a review comment on this form..." />
            <Button
              size="sm"
              onClick={async () => {
                if (!commentBody.trim()) return;
                await apiRequest(`/api/v1/forms/${form.id}/comments/`, { method: "POST", body: { body: commentBody } });
                setCommentBody("");
                setComments(await apiRequest(`/api/v1/forms/${form.id}/comments/`));
              }}
            >
              Post
            </Button>
          </div>
          <div className="space-y-2">
            {comments.map((c) => (
              <div key={c.id} className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs">
                <div className="font-medium">{c.author_email}</div>
                <p className="mt-1 text-zinc-600 dark:text-zinc-300">{c.body}</p>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
};
