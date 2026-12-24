import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Calculator,
  ChevronDown,
  ChevronRight,
  ClipboardCopy,
  ClipboardPaste,
  Copy,
  Database,
  Layers,
  Monitor,
  Palette,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
  X,
} from "lucide-react";
import { apiRequest } from "../../lib/api";
import type { FormFieldSchema } from "../forms/FieldRenderer";
import {
  BUILTIN_DESIGN_PRESETS,
  deleteCustomPreset,
  loadCustomPresets,
  safePreviewFormula,
  sanitizeDesignPatch,
  saveCustomPreset,
  type DesignPreset,
  type FieldDesignConfig,
  type GlobalFormTheme,
  type ViewportMode,
} from "../../lib/fieldDesignEngine";
import { getFieldSpec, type FieldControlDef } from "../../lib/fieldSpecs";
import { FieldIcon } from "./FieldIcon";

export interface FieldInspectorPanelProps {
  field: FormFieldSchema | null;
  allFields: FormFieldSchema[];
  formTheme: GlobalFormTheme;
  viewport: ViewportMode;
  onViewportChange: (v: ViewportMode) => void;
  onUpdateField: (patch: Partial<FormFieldSchema>) => void;
  onUpdateDesign: (patch: Partial<FieldDesignConfig>) => void;
  onResetField: () => void;
  onResetDesign: () => void;
  onDuplicateField: () => void;
  onUpdateFormTheme: (patch: Partial<GlobalFormTheme>) => void;
  copiedDesign: Partial<FieldDesignConfig> | null;
  onCopyDesign: () => void;
  onPasteDesign: () => void;
  onApplyDesignToCompatible: () => void;
  onOpenLogicTab?: () => void;
}

interface DataTableOption {
  id: string;
  name: string;
}

const FONT_OPTIONS = [
  { value: "Inter, system-ui, sans-serif", label: "Inter (Sans)" },
  { value: "'Plus Jakarta Sans', system-ui, sans-serif", label: "Plus Jakarta Sans" },
  { value: "Georgia, serif", label: "Georgia (Serif)" },
  { value: "'JetBrains Mono', monospace", label: "JetBrains Mono" },
  { value: "system-ui, -apple-system, sans-serif", label: "System UI" },
];

const COLOR_SWATCHES = [
  "#4f46e5",
  "#2563eb",
  "#0891b2",
  "#059669",
  "#d97706",
  "#dc2626",
  "#7c3aed",
  "#0f172a",
  "#64748b",
  "#ffffff",
];

function InspectorSection({
  title,
  badge,
  defaultOpen = true,
  children,
}: {
  title: string;
  badge?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-slate-200/80 dark:border-slate-800/80">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between px-3.5 py-2.5 text-left hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition"
      >
        <div className="flex items-center gap-1.5">
          {open ? (
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          )}
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            {title}
          </span>
        </div>
        {badge && (
          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
            {badge}
          </span>
        )}
      </button>
      {open && <div className="px-3.5 pb-3.5 pt-1 space-y-3">{children}</div>}
    </div>
  );
}

function ColorPickerControl({
  label,
  value,
  onChange,
  onReset,
}: {
  label: string;
  value?: string;
  onChange: (val: string) => void;
  onReset?: () => void;
}) {
  const safeHex = /^#[0-9a-fA-F]{6}$/.test(value || "") ? value! : "#4f46e5";
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">{label}</label>
        {value && onReset && (
          <button
            type="button"
            onClick={onReset}
            className="text-[10px] text-slate-400 hover:text-indigo-600"
            title="Reset color"
          >
            Reset
          </button>
        )}
      </div>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={safeHex}
          onChange={(e) => onChange(e.target.value)}
          className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer bg-transparent p-0.5 shrink-0"
        />
        <input
          type="text"
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder="#4f46e5 or transparent"
          className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
        />
      </div>
      <div className="flex items-center gap-1 flex-wrap">
        {COLOR_SWATCHES.map((sw) => (
          <button
            key={sw}
            type="button"
            onClick={() => onChange(sw)}
            title={sw}
            className={`w-4 h-4 rounded-full border transition ${
              value === sw ? "ring-2 ring-indigo-500 ring-offset-1" : "border-slate-300 dark:border-slate-600"
            }`}
            style={{ backgroundColor: sw }}
          />
        ))}
      </div>
    </div>
  );
}

function OptionsEditorControl({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string[];
  onChange: (next: string[]) => void;
}) {
  const items = Array.isArray(value) && value.length ? value : ["Option 1", "Option 2"];
  const [newOpt, setNewOpt] = useState("");

  const addOption = () => {
    const trimmed = newOpt.trim() || `Option ${items.length + 1}`;
    onChange([...items, trimmed]);
    setNewOpt("");
  };

  const move = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    [next[idx], next[target]] = [next[target], next[idx]];
    onChange(next);
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">{label}</label>
        <span className="text-[10px] text-slate-400">{items.length} items</span>
      </div>
      <div className="space-y-1.5 max-h-44 overflow-y-auto pr-0.5">
        {items.map((opt, idx) => (
          <div key={idx} className="flex items-center gap-1">
            <input
              type="text"
              value={opt}
              onChange={(e) => {
                const next = items.map((o, i) => (i === idx ? e.target.value : o));
                onChange(next);
              }}
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
            />
            <button
              type="button"
              disabled={idx === 0}
              onClick={() => move(idx, -1)}
              className="p-1 rounded text-slate-400 hover:text-slate-700 disabled:opacity-30"
              title="Move up"
            >
              <ArrowUp className="w-3 h-3" />
            </button>
            <button
              type="button"
              disabled={idx === items.length - 1}
              onClick={() => move(idx, 1)}
              className="p-1 rounded text-slate-400 hover:text-slate-700 disabled:opacity-30"
              title="Move down"
            >
              <ArrowDown className="w-3 h-3" />
            </button>
            <button
              type="button"
              disabled={items.length <= 1}
              onClick={() => onChange(items.filter((_, i) => i !== idx))}
              className="p-1 rounded text-slate-400 hover:text-rose-600 disabled:opacity-30"
              title="Remove option"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-1.5">
        <input
          type="text"
          value={newOpt}
          onChange={(e) => setNewOpt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addOption();
            }
          }}
          placeholder="Add option..."
          className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
        />
        <button
          type="button"
          onClick={addOption}
          className="px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 inline-flex items-center gap-1 shrink-0"
        >
          <Plus className="w-3 h-3" /> Add
        </button>
      </div>
    </div>
  );
}

function FormulaEditorControl({
  label,
  value,
  placeholder,
  allFields,
  onChange,
}: {
  label: string;
  value: string;
  placeholder?: string;
  allFields: FormFieldSchema[];
  onChange: (val: string) => void;
}) {
  const numericKeys = useMemo(
    () =>
      allFields
        .filter((f) =>
          ["number", "decimal", "currency", "percentage", "quantity", "slider", "rating", "star_rating", "nps"].includes(
            f.type
          )
        )
        .map((f) => f.key),
    [allFields]
  );

  const sampleAnswers = useMemo(() => {
    const obj: Record<string, number> = {};
    numericKeys.forEach((k, idx) => {
      obj[k] = (idx + 1) * 10;
    });
    obj.quantity = obj.quantity ?? 2;
    obj.unit_price = obj.unit_price ?? 100;
    obj.price = obj.price ?? 100;
    return obj;
  }, [numericKeys]);

  const preview = useMemo(() => safePreviewFormula(value || "", sampleAnswers), [value, sampleAnswers]);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300 flex items-center gap-1">
          <Calculator className="w-3 h-3 text-indigo-500" />
          {label}
        </label>
        <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400">Safe AST</span>
      </div>
      <textarea
        rows={2}
        value={value || ""}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder || "quantity * 100"}
        className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
      />
      {numericKeys.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {numericKeys.slice(0, 6).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => onChange(value ? `${value} + ${k}` : k)}
              className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-mono hover:bg-indigo-100"
            >
              +{k}
            </button>
          ))}
        </div>
      )}
      {value && (
        <div
          className={`px-2.5 py-1.5 rounded-lg text-[11px] flex items-center justify-between ${
            preview.error
              ? "bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/50"
              : "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900/50"
          }`}
        >
          <span>{preview.error ? preview.error : "Sample Preview"}</span>
          {!preview.error && <span className="font-mono font-semibold">{preview.value ?? "—"}</span>}
        </div>
      )}
    </div>
  );
}

export function FieldInspectorPanel({
  field,
  allFields,
  formTheme,
  viewport,
  onViewportChange,
  onUpdateField,
  onUpdateDesign,
  onResetField,
  onResetDesign,
  onDuplicateField,
  onUpdateFormTheme,
  copiedDesign,
  onCopyDesign,
  onPasteDesign,
  onApplyDesignToCompatible,
  onOpenLogicTab,
}: FieldInspectorPanelProps) {
  const [activeTab, setActiveTab] = useState<"properties" | "design">("properties");
  const [settingsSearch, setSettingsSearch] = useState("");
  const [tables, setTables] = useState<DataTableOption[]>([]);
  const [customPresets, setCustomPresets] = useState<DesignPreset[]>(() => loadCustomPresets());
  const [newPresetName, setNewPresetName] = useState("");
  const [showPresetSaver, setShowPresetSaver] = useState(false);

  useEffect(() => {
    let active = true;
    apiRequest("/api/v1/data/tables/")
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res) ? res : res?.results || res?.tables || [];
        setTables(
          list.map((t: any) => ({
            id: String(t.id),
            name: t.name || t.title || `Table ${t.id}`,
          }))
        );
      })
      .catch(() => {
        // Optional Data Studio tables list
      });
    return () => {
      active = false;
    };
  }, []);

  const spec = useMemo(() => (field ? getFieldSpec(field.type) : null), [field]);
  const query = settingsSearch.trim().toLowerCase();

  const matchesSearch = (label: string, key: string) =>
    !query || label.toLowerCase().includes(query) || key.toLowerCase().includes(query);

  const renderControl = (ctrl: FieldControlDef) => {
    if (!field || !spec) return null;
    if (ctrl.showIf && !ctrl.showIf(field)) return null;
    if (!matchesSearch(ctrl.label, ctrl.key)) return null;

    const isDesign = ctrl.target === "design";
    const designObj = field.design || {};
    const currentVal = isDesign
      ? designObj[ctrl.key] ?? spec.defaultDesign[ctrl.key]
      : field[ctrl.key] ?? spec.defaultConfig[ctrl.key];

    const setVal = (val: any) => {
      if (isDesign) {
        onUpdateDesign(sanitizeDesignPatch({ [ctrl.key]: val, inherit_theme: false }));
      } else {
        onUpdateField({ [ctrl.key]: val });
      }
    };

    switch (ctrl.control) {
      case "text":
        return (
          <div key={ctrl.key} className="space-y-1">
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block">
              {ctrl.label}
            </label>
            <input
              type="text"
              value={currentVal ?? ""}
              onChange={(e) => setVal(e.target.value)}
              placeholder={ctrl.placeholder}
              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
            />
            {ctrl.tooltip && <p className="text-[10px] text-slate-400">{ctrl.tooltip}</p>}
          </div>
        );

      case "textarea":
      case "code":
        return (
          <div key={ctrl.key} className="space-y-1">
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block">
              {ctrl.label}
            </label>
            <textarea
              rows={ctrl.control === "code" ? 4 : 2}
              value={currentVal ?? ""}
              onChange={(e) => setVal(e.target.value)}
              placeholder={ctrl.placeholder}
              className={`w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500 ${
                ctrl.control === "code" ? "font-mono" : ""
              }`}
            />
            {ctrl.tooltip && <p className="text-[10px] text-slate-400">{ctrl.tooltip}</p>}
          </div>
        );

      case "number":
        return (
          <div key={ctrl.key} className="space-y-1">
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block">
              {ctrl.label}
            </label>
            <input
              type="number"
              min={ctrl.min}
              max={ctrl.max}
              step={ctrl.step ?? 1}
              value={currentVal ?? ""}
              onChange={(e) => setVal(e.target.value === "" ? undefined : Number(e.target.value))}
              placeholder={ctrl.placeholder}
              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
            />
          </div>
        );

      case "toggle":
        return (
          <label
            key={ctrl.key}
            className="flex items-center justify-between gap-2 py-0.5 cursor-pointer select-none"
          >
            <span className="text-xs text-slate-700 dark:text-slate-300">{ctrl.label}</span>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(currentVal)}
              onClick={() => setVal(!currentVal)}
              className={`w-9 h-5 rounded-full transition-colors p-0.5 shrink-0 ${
                currentVal ? "bg-indigo-600" : "bg-slate-300 dark:bg-slate-700"
              }`}
            >
              <span
                className={`block w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                  currentVal ? "translate-x-4" : "translate-x-0"
                }`}
              />
            </button>
          </label>
        );

      case "select":
        return (
          <div key={ctrl.key} className="space-y-1">
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block">
              {ctrl.label}
            </label>
            <select
              value={String(currentVal ?? "")}
              onChange={(e) => setVal(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
            >
              {(ctrl.options || []).map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        );

      case "segmented":
        return (
          <div key={ctrl.key} className="space-y-1">
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block">
              {ctrl.label}
            </label>
            <div className="grid grid-flow-col auto-cols-fr gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/80">
              {(ctrl.options || []).map((opt) => {
                const active = String(currentVal ?? "") === String(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setVal(/^\d+$/.test(opt.value) ? Number(opt.value) : opt.value)}
                    className={`px-2 py-1 rounded-md text-[11px] font-medium transition truncate ${
                      active
                        ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        );

      case "slider":
        return (
          <div key={ctrl.key} className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                {ctrl.label}
              </label>
              <span className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400">
                {currentVal ?? ctrl.min ?? 0}
                {ctrl.unit || ""}
              </span>
            </div>
            <input
              type="range"
              min={ctrl.min ?? 0}
              max={ctrl.max ?? 100}
              step={ctrl.step ?? 1}
              value={Number(currentVal ?? ctrl.min ?? 0)}
              onChange={(e) => setVal(Number(e.target.value))}
              className="w-full accent-indigo-600 cursor-pointer"
            />
          </div>
        );

      case "color":
        return (
          <ColorPickerControl
            key={ctrl.key}
            label={ctrl.label}
            value={currentVal}
            onChange={(val) => setVal(val)}
            onReset={() => setVal(undefined)}
          />
        );

      case "tags": {
        const arr: string[] = Array.isArray(currentVal)
          ? currentVal
          : typeof currentVal === "string" && currentVal.trim()
          ? currentVal.split(",").map((s) => s.trim()).filter(Boolean)
          : [];
        return (
          <div key={ctrl.key} className="space-y-1">
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block">
              {ctrl.label}
            </label>
            <input
              type="text"
              value={arr.join(", ")}
              onChange={(e) =>
                setVal(
                  e.target.value
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean)
                )
              }
              placeholder={ctrl.placeholder || "Comma-separated values"}
              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
            />
          </div>
        );
      }

      case "checkbox_group": {
        const selected: string[] = Array.isArray(currentVal) ? currentVal : [];
        return (
          <div key={ctrl.key} className="space-y-1.5">
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block">
              {ctrl.label}
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {(ctrl.options || []).map((opt) => {
                const checked = selected.includes(opt.value);
                return (
                  <label
                    key={opt.value}
                    className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg border text-[11px] cursor-pointer transition ${
                      checked
                        ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300"
                        : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setVal(checked ? selected.filter((v) => v !== opt.value) : [...selected, opt.value])
                      }
                      className="accent-indigo-600 rounded"
                    />
                    <span className="truncate">{opt.label}</span>
                  </label>
                );
              })}
            </div>
          </div>
        );
      }

      case "options":
        return (
          <OptionsEditorControl
            key={ctrl.key}
            label={ctrl.label}
            value={Array.isArray(currentVal) ? currentVal : []}
            onChange={(next) => setVal(next)}
          />
        );

      case "formula":
        return (
          <FormulaEditorControl
            key={ctrl.key}
            label={ctrl.label}
            value={String(currentVal || "")}
            placeholder={ctrl.placeholder}
            allFields={allFields}
            onChange={(val) => setVal(val)}
          />
        );

      case "dataset":
        return (
          <div key={ctrl.key} className="space-y-1">
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300 flex items-center gap-1">
              <Database className="w-3 h-3 text-indigo-500" />
              {ctrl.label}
            </label>
            <select
              value={String(currentVal || "")}
              onChange={(e) => setVal(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
            >
              <option value="">None (use fallback options)</option>
              {tables.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            {tables.length === 0 && (
              <p className="text-[10px] text-slate-400">Create tables in Data Studio to bind live records.</p>
            )}
          </div>
        );

      default:
        return null;
    }
  };

  // Global Form Theme Inspector when no field is selected
  if (!field || !spec) {
    return (
      <div
        className="flex flex-col h-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden"
        data-testid="field-inspector-panel"
      >
        <div className="px-3.5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80">
          <div className="flex items-center gap-2">
            <Palette className="w-4 h-4 text-indigo-600" />
            <div>
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white">Global Form Design</h3>
              <p className="text-[11px] text-slate-500">Select a field on the canvas to inspect its properties.</p>
            </div>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">
          <InspectorSection title="Global Theme Tokens" defaultOpen>
            <ColorPickerControl
              label="Primary Accent Color"
              value={formTheme.accent || "#4f46e5"}
              onChange={(accent) => onUpdateFormTheme({ accent })}
            />
            <ColorPickerControl
              label="Form Canvas Background"
              value={formTheme.bg || "#ffffff"}
              onChange={(bg) => onUpdateFormTheme({ bg })}
            />
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block">
                Global Font Family
              </label>
              <select
                value={formTheme.font || FONT_OPTIONS[0].value}
                onChange={(e) => onUpdateFormTheme({ font: e.target.value })}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                {FONT_OPTIONS.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block">
                Input Corner Radius
              </label>
              <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
                {[
                  { label: "Sharp", value: "0.25rem" },
                  { label: "Soft", value: "0.625rem" },
                  { label: "Round", value: "0.875rem" },
                  { label: "Pill", value: "1.25rem" },
                ].map((r) => (
                  <button
                    key={r.value}
                    type="button"
                    onClick={() => onUpdateFormTheme({ radius: r.value })}
                    className={`py-1 text-[11px] rounded-md font-medium ${
                      (formTheme.radius || "0.625rem") === r.value
                        ? "bg-white dark:bg-slate-900 text-indigo-600 shadow-xs"
                        : "text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
          </InspectorSection>
        </div>
      </div>
    );
  }

  const design: FieldDesignConfig = field.design || {};
  const inheritTheme = design.inherit_theme !== false;
  const respDesign = design.responsive?.[viewport] || {};

  const updateResponsiveDesign = (patch: Partial<Omit<FieldDesignConfig, "responsive">>) => {
    const cleanPatch = sanitizeDesignPatch(patch);
    const nextResp = {
      ...(design.responsive || {}),
      [viewport]: {
        ...(design.responsive?.[viewport] || {}),
        ...cleanPatch,
      },
    };
    onUpdateDesign({ responsive: nextResp });
  };

  const allPresets = [...customPresets, ...BUILTIN_DESIGN_PRESETS];

  return (
    <div
      className="flex flex-col h-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden"
      data-testid="field-inspector-panel"
    >
      {/* Selected Field Header */}
      <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/90 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <FieldIcon name={spec.icon} className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                {field.label || spec.label}
              </div>
              <div className="text-[10px] text-slate-500 font-mono truncate">{spec.type}</div>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onDuplicateField}
              title="Duplicate field"
              className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onResetField}
              title="Reset field properties & design to defaults"
              className="p-1.5 rounded-lg text-slate-500 hover:text-amber-600 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Sticky Properties / Design Tab Switcher */}
        <div className="grid grid-cols-2 gap-1 p-1 mt-2.5 rounded-xl bg-slate-200/70 dark:bg-slate-800">
          <button
            type="button"
            data-testid="inspector-tab-properties"
            onClick={() => setActiveTab("properties")}
            className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition ${
              activeTab === "properties"
                ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" /> Properties
          </button>
          <button
            type="button"
            data-testid="inspector-tab-design"
            onClick={() => setActiveTab("design")}
            className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition ${
              activeTab === "design"
                ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <Palette className="w-3.5 h-3.5" /> Design
          </button>
        </div>

        {/* Settings Search */}
        <div className="relative mt-2">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={settingsSearch}
            onChange={(e) => setSettingsSearch(e.target.value)}
            placeholder={`Search ${activeTab} settings...`}
            className="w-full pl-8 pr-7 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
          />
          {settingsSearch && (
            <button
              type="button"
              onClick={() => setSettingsSearch("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 overflow-y-auto">
        {activeTab === "properties" ? (
          <>
            {/* 1. General Properties */}
            {spec.universal.general && (
              <InspectorSection title="General" defaultOpen>
                {matchesSearch("Field Label", "label") && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block">
                      Field Label
                    </label>
                    <input
                      type="text"
                      data-testid="inspector-input-label"
                      value={field.label || ""}
                      onChange={(e) => onUpdateField({ label: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                )}
                {matchesSearch("Description Help Text", "description") && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block">
                      Description / Help Text
                    </label>
                    <textarea
                      rows={2}
                      data-testid="inspector-input-description"
                      value={field.description || ""}
                      onChange={(e) => onUpdateField({ description: e.target.value })}
                      placeholder="Optional helper guidance shown under label"
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                )}
                {spec.universal.placeholder && matchesSearch("Placeholder", "placeholder") && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block">
                      Placeholder
                    </label>
                    <input
                      type="text"
                      data-testid="inspector-input-placeholder"
                      value={field.placeholder || ""}
                      onChange={(e) => onUpdateField({ placeholder: e.target.value })}
                      placeholder="Hint text inside input..."
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                )}
                {spec.universal.defaultValue && matchesSearch("Default Value", "default_value") && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block">
                      Default Value
                    </label>
                    <input
                      type="text"
                      value={field.default_value ?? ""}
                      onChange={(e) => onUpdateField({ default_value: e.target.value })}
                      placeholder="Pre-filled value (optional)"
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                )}
              </InspectorSection>
            )}

            {/* 2. Field-Specific Properties */}
            {spec.specificProperties.length > 0 && (
              <InspectorSection
                title={`${spec.label} Settings`}
                badge={`${spec.specificProperties.length}`}
                defaultOpen
              >
                {spec.specificProperties.map((ctrl) => renderControl(ctrl))}
              </InspectorSection>
            )}

            {/* 3. Validation */}
            {spec.universal.validation && (
              <InspectorSection title="Validation & State" defaultOpen={false}>
                {matchesSearch("Required Field", "required") && (
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="text-xs text-slate-700 dark:text-slate-300">Required Field</span>
                    <button
                      type="button"
                      data-testid="inspector-toggle-required"
                      role="switch"
                      aria-checked={Boolean(field.required)}
                      onClick={() => onUpdateField({ required: !field.required })}
                      className={`w-9 h-5 rounded-full transition-colors p-0.5 ${
                        field.required ? "bg-indigo-600" : "bg-slate-300 dark:bg-slate-700"
                      }`}
                    >
                      <span
                        className={`block w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                          field.required ? "translate-x-4" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </label>
                )}
                {matchesSearch("Read Only", "read_only") && (
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="text-xs text-slate-700 dark:text-slate-300">Read-Only</span>
                    <input
                      type="checkbox"
                      checked={Boolean(field.read_only)}
                      onChange={(e) => onUpdateField({ read_only: e.target.checked })}
                      className="accent-indigo-600 rounded"
                    />
                  </label>
                )}
                {matchesSearch("Custom Error Message", "validation_message") && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block">
                      Custom Error Message
                    </label>
                    <input
                      type="text"
                      value={field.validation_message || ""}
                      onChange={(e) => onUpdateField({ validation_message: e.target.value })}
                      placeholder="Please provide a valid value"
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </div>
                )}
              </InspectorSection>
            )}

            {/* 4. Advanced & Data */}
            {spec.universal.advanced && (
              <InspectorSection title="Advanced & Data" defaultOpen={false}>
                {matchesSearch("Field Key Variable", "key") && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block">
                      Field Key / API Variable
                    </label>
                    <input
                      type="text"
                      value={field.key || ""}
                      onChange={(e) =>
                        onUpdateField({
                          key: e.target.value.replace(/[^a-zA-Z0-9_]/g, "_").slice(0, 64),
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    />
                  </div>
                )}
                {matchesSearch("Export Label", "export_label") && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block">
                      CSV / Export Column Name
                    </label>
                    <input
                      type="text"
                      value={field.export_label || ""}
                      onChange={(e) => onUpdateField({ export_label: e.target.value })}
                      placeholder={field.label || field.key}
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </div>
                )}
                {onOpenLogicTab && (
                  <button
                    type="button"
                    onClick={onOpenLogicTab}
                    className="w-full py-1.5 px-2.5 rounded-lg border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/50 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 text-xs font-medium hover:bg-indigo-100/70 transition"
                  >
                    Configure Conditional Logic Rules →
                  </button>
                )}
              </InspectorSection>
            )}
          </>
        ) : (
          /* ===================== DESIGN TAB ===================== */
          <>
            {/* Theme Inheritance & Style Transfer Toolbar */}
            <div className="px-3.5 py-2.5 border-b border-slate-200/80 dark:border-slate-800/80 space-y-2.5 bg-slate-50/50 dark:bg-slate-900/50">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  Inherit Form Theme
                </span>
                <button
                  type="button"
                  data-testid="inspector-toggle-inherit-theme"
                  role="switch"
                  aria-checked={inheritTheme}
                  onClick={() => onUpdateDesign({ inherit_theme: !inheritTheme })}
                  className={`w-9 h-5 rounded-full transition-colors p-0.5 ${
                    inheritTheme ? "bg-indigo-600" : "bg-slate-300 dark:bg-slate-700"
                  }`}
                >
                  <span
                    className={`block w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                      inheritTheme ? "translate-x-4" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={onCopyDesign}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:border-indigo-400"
                >
                  <ClipboardCopy className="w-3 h-3" /> Copy
                </button>
                <button
                  type="button"
                  disabled={!copiedDesign}
                  onClick={onPasteDesign}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:border-indigo-400 disabled:opacity-40"
                >
                  <ClipboardPaste className="w-3 h-3" /> Paste
                </button>
                <button
                  type="button"
                  onClick={onApplyDesignToCompatible}
                  title="Apply current field style to all compatible fields in this form"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:border-indigo-400"
                >
                  <Layers className="w-3 h-3" /> Apply All
                </button>
                <button
                  type="button"
                  onClick={onResetDesign}
                  title="Reset this field's design tokens"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium text-amber-700 dark:text-amber-400 hover:border-amber-400 ml-auto"
                >
                  <RotateCcw className="w-3 h-3" /> Reset
                </button>
              </div>
            </div>

            {/* Field-Specific Design Controls */}
            {spec.specificDesign.length > 0 && (
              <InspectorSection
                title={`${spec.label} Design`}
                badge={`${spec.specificDesign.length}`}
                defaultOpen
              >
                {spec.specificDesign.map((ctrl) => renderControl(ctrl))}
              </InspectorSection>
            )}

            {/* Layout */}
            {spec.universal.layout && (
              <InspectorSection title="Layout & Spacing" defaultOpen>
                {matchesSearch("Width Column", "width") && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block">
                      Field Width (12-Column Grid)
                    </label>
                    <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
                      {[
                        { value: "full", label: "100%" },
                        { value: "two_thirds", label: "2/3" },
                        { value: "half", label: "1/2" },
                        { value: "one_third", label: "1/3" },
                      ].map((w) => {
                        const active = (design.width || field.width || "full") === w.value;
                        return (
                          <button
                            key={w.value}
                            type="button"
                            data-testid={`design-width-${w.value}`}
                            onClick={() => {
                              onUpdateField({ width: w.value as any });
                              onUpdateDesign({ width: w.value as any });
                            }}
                            className={`py-1 rounded-md text-[11px] font-medium transition ${
                              active
                                ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs"
                                : "text-slate-600 dark:text-slate-400"
                            }`}
                          >
                            {w.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                {matchesSearch("Label Position", "label_position") && spec.hasInput && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block">
                      Label Position
                    </label>
                    <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
                      {[
                        { value: "top", label: "Top" },
                        { value: "left", label: "Left" },
                        { value: "hidden", label: "Hidden" },
                      ].map((lp) => (
                        <button
                          key={lp.value}
                          type="button"
                          onClick={() =>
                            onUpdateDesign({
                              label_position: lp.value as any,
                              label_visible: lp.value !== "hidden",
                            })
                          }
                          className={`py-1 rounded-md text-[11px] font-medium ${
                            (design.label_position || "top") === lp.value
                              ? "bg-white dark:bg-slate-900 text-indigo-600 shadow-xs"
                              : "text-slate-600 dark:text-slate-400"
                          }`}
                        >
                          {lp.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {matchesSearch("Padding", "padding") && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-600 dark:text-slate-300">Container Padding</span>
                      <span className="font-mono text-indigo-600">{design.padding ?? 0}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={32}
                      step={2}
                      value={design.padding ?? 0}
                      onChange={(e) => onUpdateDesign({ padding: Number(e.target.value), inherit_theme: false })}
                      className="w-full accent-indigo-600"
                    />
                  </div>
                )}
              </InspectorSection>
            )}

            {/* Typography */}
            {spec.universal.typography && (
              <InspectorSection title="Typography" defaultOpen={false}>
                {matchesSearch("Font Family", "font_family") && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block">
                      Font Family
                    </label>
                    <select
                      value={design.font_family || formTheme.font || FONT_OPTIONS[0].value}
                      onChange={(e) =>
                        onUpdateDesign({ font_family: e.target.value, inherit_theme: false })
                      }
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      {FONT_OPTIONS.map((f) => (
                        <option key={f.value} value={f.value}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {matchesSearch("Font Size", "font_size") && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-600 dark:text-slate-300">Font Size</span>
                      <span className="font-mono text-indigo-600">{design.font_size ?? 14}px</span>
                    </div>
                    <input
                      type="range"
                      min={11}
                      max={28}
                      step={1}
                      value={design.font_size ?? 14}
                      onChange={(e) =>
                        onUpdateDesign({ font_size: Number(e.target.value), inherit_theme: false })
                      }
                      className="w-full accent-indigo-600"
                    />
                  </div>
                )}
                {matchesSearch("Label Color", "label_color") && (
                  <ColorPickerControl
                    label="Label Color"
                    value={design.label_color}
                    onChange={(val) => onUpdateDesign({ label_color: val, inherit_theme: false })}
                    onReset={() => onUpdateDesign({ label_color: undefined })}
                  />
                )}
                {matchesSearch("Input Text Color", "input_text_color") && spec.hasInput && (
                  <ColorPickerControl
                    label="Input Text Color"
                    value={design.input_text_color}
                    onChange={(val) => onUpdateDesign({ input_text_color: val, inherit_theme: false })}
                    onReset={() => onUpdateDesign({ input_text_color: undefined })}
                  />
                )}
              </InspectorSection>
            )}

            {/* Appearance */}
            {spec.universal.appearance && (
              <InspectorSection title="Appearance & Borders" defaultOpen={false}>
                {matchesSearch("Background Color", "background_color") && (
                  <ColorPickerControl
                    label="Background Color"
                    value={design.background_color}
                    onChange={(val) => onUpdateDesign({ background_color: val, inherit_theme: false })}
                    onReset={() => onUpdateDesign({ background_color: undefined })}
                  />
                )}
                {matchesSearch("Border Color", "border_color") && (
                  <ColorPickerControl
                    label="Border Color"
                    value={design.border_color}
                    onChange={(val) => onUpdateDesign({ border_color: val, inherit_theme: false })}
                    onReset={() => onUpdateDesign({ border_color: undefined })}
                  />
                )}
                {matchesSearch("Focus Ring Color", "focus_ring_color") && spec.hasInput && (
                  <ColorPickerControl
                    label="Focus Ring / Accent"
                    value={design.focus_ring_color}
                    onChange={(val) => onUpdateDesign({ focus_ring_color: val, inherit_theme: false })}
                    onReset={() => onUpdateDesign({ focus_ring_color: undefined })}
                  />
                )}
                {matchesSearch("Border Radius", "border_radius") && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-600 dark:text-slate-300">Border Radius</span>
                      <span className="font-mono text-indigo-600">{design.border_radius ?? 10}px</span>
                    </div>
                    <input
                      type="range"
                      data-testid="design-slider-border-radius"
                      min={0}
                      max={28}
                      step={1}
                      value={design.border_radius ?? 10}
                      onChange={(e) =>
                        onUpdateDesign({ border_radius: Number(e.target.value), inherit_theme: false })
                      }
                      className="w-full accent-indigo-600"
                    />
                  </div>
                )}
                {matchesSearch("Border Width", "border_width") && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-600 dark:text-slate-300">Border Width</span>
                      <span className="font-mono text-indigo-600">{design.border_width ?? 1}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={4}
                      step={1}
                      value={design.border_width ?? 1}
                      onChange={(e) =>
                        onUpdateDesign({ border_width: Number(e.target.value), inherit_theme: false })
                      }
                      className="w-full accent-indigo-600"
                    />
                  </div>
                )}
                {matchesSearch("Shadow", "shadow") && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block">
                      Elevation Shadow
                    </label>
                    <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
                      {(["none", "sm", "md", "lg"] as const).map((sh) => (
                        <button
                          key={sh}
                          type="button"
                          onClick={() => onUpdateDesign({ shadow: sh, inherit_theme: false })}
                          className={`py-1 rounded-md text-[11px] font-medium uppercase ${
                            (design.shadow || "none") === sh
                              ? "bg-white dark:bg-slate-900 text-indigo-600 shadow-xs"
                              : "text-slate-500"
                          }`}
                        >
                          {sh}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </InspectorSection>
            )}

            {/* Responsive Overrides */}
            {spec.universal.responsive && (
              <InspectorSection title="Responsive Overrides" badge={viewport} defaultOpen={false}>
                <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
                  {[
                    { id: "desktop" as ViewportMode, label: "Desktop", icon: Monitor },
                    { id: "tablet" as ViewportMode, label: "Tablet", icon: Tablet },
                    { id: "mobile" as ViewportMode, label: "Mobile", icon: Smartphone },
                  ].map((vp) => {
                    const VpIcon = vp.icon;
                    return (
                      <button
                        key={vp.id}
                        type="button"
                        onClick={() => onViewportChange(vp.id)}
                        className={`flex items-center justify-center gap-1 py-1 rounded-md text-[11px] font-medium ${
                          viewport === vp.id
                            ? "bg-white dark:bg-slate-900 text-indigo-600 shadow-xs"
                            : "text-slate-500"
                        }`}
                      >
                        <VpIcon className="w-3 h-3" /> {vp.label}
                      </button>
                    );
                  })}
                </div>
                <div className="space-y-2 pt-1">
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block">
                      {viewport.charAt(0).toUpperCase() + viewport.slice(1)} Width Override
                    </label>
                    <select
                      value={respDesign.width || ""}
                      onChange={(e) =>
                        updateResponsiveDesign({
                          width: (e.target.value || undefined) as any,
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      <option value="">Inherit base width</option>
                      <option value="full">Full (100%)</option>
                      <option value="half">Half (50%)</option>
                      <option value="one_third">One Third (33%)</option>
                      <option value="two_thirds">Two Thirds (66%)</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-600 dark:text-slate-300">
                        {viewport.charAt(0).toUpperCase() + viewport.slice(1)} Font Size
                      </span>
                      <span className="font-mono text-indigo-600">
                        {respDesign.font_size ? `${respDesign.font_size}px` : "Inherit"}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={11}
                      max={24}
                      step={1}
                      value={respDesign.font_size ?? design.font_size ?? 14}
                      onChange={(e) => updateResponsiveDesign({ font_size: Number(e.target.value) })}
                      className="w-full accent-indigo-600"
                    />
                  </div>
                </div>
              </InspectorSection>
            )}

            {/* Design Presets */}
            <InspectorSection title="Design Presets" badge={`${allPresets.length}`} defaultOpen={false}>
              <div className="space-y-1.5">
                {allPresets.map((preset) => (
                  <div
                    key={preset.id}
                    className="flex items-center justify-between gap-2 p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-indigo-400 transition bg-slate-50/50 dark:bg-slate-900/50"
                  >
                    <button
                      type="button"
                      onClick={() => onUpdateDesign(sanitizeDesignPatch(preset.design))}
                      className="text-left min-w-0 flex-1"
                    >
                      <div className="text-xs font-medium text-slate-800 dark:text-slate-100 flex items-center gap-1 truncate">
                        <Sparkles className="w-3 h-3 text-indigo-500 shrink-0" />
                        {preset.name}
                      </div>
                      <div className="text-[10px] text-slate-500 truncate">{preset.description}</div>
                    </button>
                    {!preset.builtIn && (
                      <button
                        type="button"
                        onClick={() => setCustomPresets(deleteCustomPreset(preset.id))}
                        className="p-1 text-slate-400 hover:text-rose-600"
                        title="Delete preset"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {showPresetSaver ? (
                <div className="flex items-center gap-1.5 pt-1">
                  <input
                    type="text"
                    value={newPresetName}
                    onChange={(e) => setNewPresetName(e.target.value)}
                    placeholder="Preset name..."
                    className="flex-1 min-w-0 px-2 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newPresetName.trim()) return;
                      setCustomPresets(saveCustomPreset(newPresetName, design));
                      setNewPresetName("");
                      setShowPresetSaver(false);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-xs font-medium"
                  >
                    Save
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowPresetSaver(true)}
                  className="w-full py-1.5 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:border-indigo-400 hover:text-indigo-600 inline-flex items-center justify-center gap-1"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" /> Save Current Style as Preset
                </button>
              )}
            </InspectorSection>
          </>
        )}
      </div>
    </div>
  );
}
