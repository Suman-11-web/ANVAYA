/**
 * ANVAYA STUDIO — Deterministic 5-Layer Field Design Resolution & Preset Engine
 *
 * Hierarchy:
 * 1. Platform default design tokens
 * 2. Global form theme
 * 3. Field-type default design
 * 4. Individual field design overrides
 * 5. Responsive breakpoint overrides (desktop / tablet / mobile)
 */

export type ViewportMode = "desktop" | "tablet" | "mobile";

export type FieldWidthMode = "full" | "half" | "one_third" | "two_thirds" | "custom";

export interface FieldDesignConfig {
  inherit_theme?: boolean;
  // Layout
  width?: FieldWidthMode;
  custom_width_percent?: number;
  alignment?: "left" | "center" | "right";
  label_position?: "top" | "left" | "floating" | "hidden";
  label_visible?: boolean;
  orientation?: "vertical" | "horizontal";
  padding?: number;
  margin?: number;
  spacing?: number;
  // Typography
  font_family?: string;
  font_size?: number;
  font_weight?: string;
  line_height?: number;
  letter_spacing?: number;
  text_align?: "left" | "center" | "right";
  label_color?: string;
  input_text_color?: string;
  placeholder_color?: string;
  description_color?: string;
  error_color?: string;
  // Appearance
  background_color?: string;
  border_color?: string;
  border_width?: number;
  border_style?: "solid" | "dashed" | "dotted" | "none";
  border_radius?: number;
  shadow?: "none" | "sm" | "md" | "lg";
  focus_ring_color?: string;
  hover_border_color?: string;
  disabled_opacity?: number;
  error_border_color?: string;
  success_border_color?: string;
  // Responsive overrides
  responsive?: {
    desktop?: Partial<Omit<FieldDesignConfig, "responsive">>;
    tablet?: Partial<Omit<FieldDesignConfig, "responsive">>;
    mobile?: Partial<Omit<FieldDesignConfig, "responsive">>;
  };
  // Field-specific design tokens
  [key: string]: any;
}

export interface GlobalFormTheme {
  accent?: string;
  bg?: string;
  radius?: string;
  font?: string;
  width?: "narrow" | "medium" | "wide";
  showProgress?: boolean;
}

export interface DesignPreset {
  id: string;
  name: string;
  description: string;
  design: Partial<FieldDesignConfig>;
  builtIn?: boolean;
}

export const PLATFORM_DEFAULT_DESIGN: Required<
  Pick<
    FieldDesignConfig,
    | "width"
    | "alignment"
    | "label_position"
    | "label_visible"
    | "orientation"
    | "font_family"
    | "font_size"
    | "font_weight"
    | "line_height"
    | "letter_spacing"
    | "text_align"
    | "border_width"
    | "border_style"
    | "border_radius"
    | "shadow"
  >
> = {
  width: "full",
  alignment: "left",
  label_position: "top",
  label_visible: true,
  orientation: "vertical",
  font_family: "Inter, system-ui, sans-serif",
  font_size: 14,
  font_weight: "400",
  line_height: 1.5,
  letter_spacing: 0,
  text_align: "left",
  border_width: 1,
  border_style: "solid",
  border_radius: 10,
  shadow: "none",
};

export const BUILTIN_DESIGN_PRESETS: DesignPreset[] = [
  {
    id: "preset-indigo-saas",
    name: "Indigo SaaS Clean",
    description: "Crisp outlined inputs with soft indigo focus ring and 10px radius.",
    builtIn: true,
    design: {
      inherit_theme: false,
      input_style: "outlined",
      border_radius: 10,
      border_width: 1,
      border_color: "#cbd5e1",
      focus_ring_color: "#4f46e5",
      shadow: "none",
      font_size: 14,
    },
  },
  {
    id: "preset-minimal-underline",
    name: "Minimal Underline",
    description: "Editorial bottom-border input style inspired by Typeform.",
    builtIn: true,
    design: {
      inherit_theme: false,
      input_style: "underline",
      border_radius: 0,
      border_width: 2,
      border_color: "#94a3b8",
      background_color: "transparent",
      focus_ring_color: "#0f172a",
      shadow: "none",
      font_size: 15,
    },
  },
  {
    id: "preset-soft-filled",
    name: "Soft Filled Surface",
    description: "Subtle tinted surface with rounded corners and gentle elevation.",
    builtIn: true,
    design: {
      inherit_theme: false,
      input_style: "filled",
      background_color: "#f8fafc",
      border_color: "#e2e8f0",
      border_radius: 14,
      border_width: 1,
      shadow: "sm",
      font_size: 14,
    },
  },
  {
    id: "preset-enterprise-contrast",
    name: "Enterprise High Contrast",
    description: "Sharp, high-legibility borders with bold labels and structured spacing.",
    builtIn: true,
    design: {
      inherit_theme: false,
      input_style: "outlined",
      border_color: "#334155",
      border_width: 2,
      border_radius: 6,
      font_weight: "500",
      font_size: 14,
      shadow: "none",
    },
  },
  {
    id: "preset-compact-dense",
    name: "Compact Dense",
    description: "Space-efficient sizing for multi-column operational intake forms.",
    builtIn: true,
    design: {
      inherit_theme: false,
      input_height: "sm",
      font_size: 13,
      padding: 8,
      border_radius: 8,
      spacing: 6,
    },
  },
];

const CUSTOM_PRESETS_KEY = "anvaya_studio_design_presets_v2";
const UNSAFE_CSS_TOKENS = ["expression(", "javascript:", "url(", "@import", "<script", "{", "}", ";"];

export function isSafeCssValue(val: unknown): boolean {
  if (val === undefined || val === null || val === "") return true;
  if (typeof val !== "string") return true;
  const low = val.toLowerCase();
  return !UNSAFE_CSS_TOKENS.some((tok) => low.includes(tok));
}

export function sanitizeDesignPatch(patch: Record<string, any>): Record<string, any> {
  const clean: Record<string, any> = {};
  for (const [k, v] of Object.entries(patch || {})) {
    if (typeof v === "string" && !isSafeCssValue(v)) continue;
    clean[k] = v;
  }
  return clean;
}

function parseRadiusPx(radius?: string | number): number {
  if (typeof radius === "number") return radius;
  if (!radius) return 10;
  if (radius.endsWith("rem")) return Math.round(parseFloat(radius) * 16) || 10;
  if (radius.endsWith("px")) return parseInt(radius, 10) || 10;
  return 10;
}

export function resolveFieldDesign(
  field: { type: string; width?: string; design?: FieldDesignConfig },
  formTheme?: GlobalFormTheme,
  fieldTypeDefaultDesign?: Partial<FieldDesignConfig>,
  viewport: ViewportMode = "desktop"
): FieldDesignConfig {
  const globalLayer: Partial<FieldDesignConfig> = {
    font_family: formTheme?.font || PLATFORM_DEFAULT_DESIGN.font_family,
    border_radius: parseRadiusPx(formTheme?.radius),
    focus_ring_color: formTheme?.accent || "#4f46e5",
    selected_color: formTheme?.accent || "#4f46e5",
    active_color: formTheme?.accent || "#4f46e5",
    active_track_color: formTheme?.accent || "#4f46e5",
  };

  const rawDesign = field.design || {};
  const inheritTheme = rawDesign.inherit_theme !== false;

  // When inherit_theme is true, still honor layout/width & field-specific design tokens
  const fieldOverride: Partial<FieldDesignConfig> = inheritTheme
    ? {
        ...rawDesign,
        font_family: rawDesign.font_family || globalLayer.font_family,
        border_radius: rawDesign.border_radius ?? globalLayer.border_radius,
        focus_ring_color: rawDesign.focus_ring_color || globalLayer.focus_ring_color,
      }
    : rawDesign;

  const responsiveLayer =
    viewport === "mobile"
      ? { ...(rawDesign.responsive?.tablet || {}), ...(rawDesign.responsive?.mobile || {}) }
      : viewport === "tablet"
      ? { ...(rawDesign.responsive?.tablet || {}) }
      : { ...(rawDesign.responsive?.desktop || {}) };

  const merged: FieldDesignConfig = {
    ...PLATFORM_DEFAULT_DESIGN,
    ...globalLayer,
    ...(fieldTypeDefaultDesign || {}),
    ...(field.width ? { width: field.width as FieldWidthMode } : {}),
    ...fieldOverride,
    ...responsiveLayer,
  };

  return merged;
}

export function getFieldGridColClass(width?: FieldWidthMode | string): string {
  switch (width) {
    case "half":
      return "md:col-span-6";
    case "one_third":
      return "md:col-span-4";
    case "two_thirds":
      return "md:col-span-8";
    default:
      return "md:col-span-12";
  }
}

export function getShadowCss(shadow?: string): string | undefined {
  switch (shadow) {
    case "sm":
      return "0 1px 2px 0 rgba(15, 23, 42, 0.06)";
    case "md":
      return "0 4px 12px -2px rgba(15, 23, 42, 0.10)";
    case "lg":
      return "0 10px 25px -5px rgba(15, 23, 42, 0.14)";
    default:
      return undefined;
  }
}

export function loadCustomPresets(): DesignPreset[] {
  try {
    const raw = localStorage.getItem(CUSTOM_PRESETS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomPreset(name: string, design: Partial<FieldDesignConfig>): DesignPreset[] {
  const existing = loadCustomPresets();
  const next: DesignPreset[] = [
    {
      id: `custom-${Date.now().toString(36)}`,
      name: name.trim() || "Custom Style",
      description: "Saved reusable field style preset.",
      design: sanitizeDesignPatch(design),
    },
    ...existing,
  ].slice(0, 20);
  try {
    localStorage.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota
  }
  return next;
}

export function deleteCustomPreset(id: string): DesignPreset[] {
  const next = loadCustomPresets().filter((p) => p.id !== id);
  try {
    localStorage.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

/**
 * Safe client-side arithmetic evaluator for live Calculated / Formula previews.
 * Strictly supports +, -, *, /, parentheses, numbers, and field keys (zero eval/Function).
 */
export function safePreviewFormula(formula: string, answers: Record<string, any>): { value: number | null; error?: string } {
  const expr = (formula || "").trim();
  if (!expr) return { value: null };
  // Tokenize numbers, identifiers, operators, parens
  const tokens = expr.match(/[A-Za-z_][A-Za-z0-9_]*|\d+(?:\.\d+)?|[+\-*/(),]/g);
  if (!tokens || tokens.join("").replace(/\s+/g, "") !== expr.replace(/\s+/g, "")) {
    return { value: null, error: "Unsupported characters in expression" };
  }
  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const parseExpr = (): number => {
    let left = parseTerm();
    while (peek() === "+" || peek() === "-") {
      const op = consume();
      const right = parseTerm();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parseFactor();
    while (peek() === "*" || peek() === "/") {
      const op = consume();
      const right = parseFactor();
      if (op === "/" && right === 0) return 0;
      left = op === "*" ? left * right : left / right;
    }
    return left;
  };

  const parseFactor = (): number => {
    const tok = peek();
    if (!tok) return 0;
    if (tok === "-") {
      consume();
      return -parseFactor();
    }
    if (tok === "+") {
      consume();
      return parseFactor();
    }
    if (tok === "(") {
      consume();
      const val = parseExpr();
      if (peek() === ")") consume();
      return val;
    }
    if (/^\d/.test(tok)) {
      consume();
      return parseFloat(tok);
    }
    if (/^[A-Za-z_]/.test(tok)) {
      const ident = consume();
      if (peek() === "(") {
        consume();
        const args: number[] = [];
        if (peek() !== ")") {
          args.push(parseExpr());
          while (peek() === ",") {
            consume();
            args.push(parseExpr());
          }
        }
        if (peek() === ")") consume();
        const fn = ident.toLowerCase();
        if (fn === "round") return Math.round((args[0] ?? 0) * Math.pow(10, args[1] ?? 0)) / Math.pow(10, args[1] ?? 0);
        if (fn === "min") return Math.min(...(args.length ? args : [0]));
        if (fn === "max") return Math.max(...(args.length ? args : [0]));
        if (fn === "abs") return Math.abs(args[0] ?? 0);
        if (fn === "floor") return Math.floor(args[0] ?? 0);
        if (fn === "ceil") return Math.ceil(args[0] ?? 0);
        if (fn === "sum") return args.reduce((a, b) => a + b, 0);
        if (fn === "avg") return args.length ? args.reduce((a, b) => a + b, 0) / args.length : 0;
        return 0;
      }
      const raw = answers?.[ident];
      const num = Number(raw);
      return Number.isFinite(num) ? num : 0;
    }
    return 0;
  };

  try {
    const result = parseExpr();
    if (!Number.isFinite(result)) return { value: null, error: "Result is not finite" };
    return { value: Math.round(result * 10000) / 10000 };
  } catch {
    return { value: null, error: "Invalid formula syntax" };
  }
}
