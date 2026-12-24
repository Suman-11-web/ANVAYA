/**
 * ANVAYA STUDIO — Schema-Driven Specifications for All 72 Canonical Field Types
 *
 * Synchronized 1-to-1 with backend/apps/forms_studio/field_types.py (SCHEMA_VERSION 2.0).
 * Every field defines its own relevant Properties controls, Design controls, defaults,
 * aliases, icon, category group, and applicable universal inspector sections.
 */
import type { FieldDesignConfig } from "./fieldDesignEngine";

export type ControlType =
  | "text"
  | "textarea"
  | "number"
  | "toggle"
  | "select"
  | "segmented"
  | "color"
  | "slider"
  | "tags"
  | "options"
  | "formula"
  | "dataset"
  | "checkbox_group"
  | "key_value"
  | "code";

export interface FieldControlDef {
  key: string;
  label: string;
  control: ControlType;
  target?: "field" | "design";
  placeholder?: string;
  tooltip?: string;
  options?: Array<{ value: string; label: string }>;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  showIf?: (field: Record<string, any>) => boolean;
}

export interface UniversalSectionFlags {
  general: boolean;
  placeholder: boolean;
  defaultValue: boolean;
  validation: boolean;
  advanced: boolean;
  layout: boolean;
  typography: boolean;
  appearance: boolean;
  responsive: boolean;
}

export interface FieldSpec {
  type: string;
  label: string;
  category: string;
  group: string;
  icon: string;
  description: string;
  aliases: string[];
  hasInput: boolean;
  schemaVersion: string;
  defaultConfig: Record<string, any>;
  defaultDesign: Partial<FieldDesignConfig>;
  universal: UniversalSectionFlags;
  specificProperties: FieldControlDef[];
  specificDesign: FieldControlDef[];
}

const INPUT_UNIVERSAL: UniversalSectionFlags = {
  general: true,
  placeholder: true,
  defaultValue: true,
  validation: true,
  advanced: true,
  layout: true,
  typography: true,
  appearance: true,
  responsive: true,
};

const CHOICE_UNIVERSAL: UniversalSectionFlags = {
  ...INPUT_UNIVERSAL,
  placeholder: false,
};

const UPLOAD_UNIVERSAL: UniversalSectionFlags = {
  general: true,
  placeholder: false,
  defaultValue: false,
  validation: true,
  advanced: true,
  layout: true,
  typography: true,
  appearance: true,
  responsive: true,
};

const CONTENT_UNIVERSAL: UniversalSectionFlags = {
  general: false,
  placeholder: false,
  defaultValue: false,
  validation: false,
  advanced: true,
  layout: true,
  typography: true,
  appearance: true,
  responsive: true,
};

const c = (
  key: string,
  label: string,
  control: ControlType,
  extra: Partial<FieldControlDef> = {}
): FieldControlDef => ({ key, label, control, target: "field", ...extra });

const d = (
  key: string,
  label: string,
  control: ControlType,
  extra: Partial<FieldControlDef> = {}
): FieldControlDef => ({ key, label, control, target: "design", ...extra });

export const FIELD_GROUPS = [
  { id: "all", label: "All Fields (72)" },
  { id: "Text & Identity", label: "A. Text & Identity (7)" },
  { id: "Numeric & Calculation", label: "B. Numeric & Calculation (7)" },
  { id: "Choice & Selection", label: "C. Choice & Selection (8)" },
  { id: "Geographic & Address", label: "D. Geographic & Address (6)" },
  { id: "Date, Time & Scheduling", label: "E. Date, Time & Scheduling (6)" },
  { id: "Ratings & Surveys", label: "F. Ratings & Surveys (9)" },
  { id: "Files, Media & Signature", label: "G. Files, Media & Signature (8)" },
  { id: "Consent & System", label: "H. Consent & System (6)" },
  { id: "Dynamic & Payments", label: "I. Dynamic & Payments (4)" },
  { id: "Quiz & Assessment", label: "J. Quiz & Assessment (2)" },
  { id: "Layout & Content", label: "K. Layout & Content (9)" },
];

export const FIELD_SPECS: FieldSpec[] = [
  /* ===================== CATEGORY A — Text & Identity (7) ===================== */
  {
    type: "short_text",
    label: "Short Text",
    category: "text",
    group: "Text & Identity",
    icon: "Type",
    description: "Single-line text input with pattern, counter, and transform rules.",
    aliases: ["text", "input", "name", "string"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { max_length: 255, show_char_counter: false, text_transform: "none" },
    defaultDesign: { inherit_theme: true, width: "full", input_style: "outlined", input_height: "md" },
    universal: INPUT_UNIVERSAL,
    specificProperties: [
      c("min_length", "Min Characters", "number", { min: 0, max: 5000 }),
      c("max_length", "Max Characters", "number", { min: 1, max: 5000 }),
      c("pattern", "Input Pattern (Safe Regex)", "text", { placeholder: "^[A-Za-z0-9-]+$", tooltip: "Validated safely on client and server." }),
      c("show_char_counter", "Character Counter", "toggle"),
      c("text_transform", "Text Transformation", "select", {
        options: [
          { value: "none", label: "None" },
          { value: "uppercase", label: "UPPERCASE" },
          { value: "lowercase", label: "lowercase" },
          { value: "capitalize", label: "Title Case" },
        ],
      }),
      c("autocomplete", "Autocomplete Hint", "select", {
        options: [
          { value: "off", label: "Off" },
          { value: "name", label: "Full Name" },
          { value: "given-name", label: "First Name" },
          { value: "organization", label: "Organization" },
        ],
      }),
    ],
    specificDesign: [
      d("input_style", "Input Style", "segmented", {
        options: [
          { value: "outlined", label: "Outlined" },
          { value: "filled", label: "Filled" },
          { value: "underline", label: "Underline" },
        ],
      }),
      d("input_height", "Input Height", "segmented", {
        options: [
          { value: "sm", label: "Compact" },
          { value: "md", label: "Medium" },
          { value: "lg", label: "Large" },
        ],
      }),
      d("prefix", "Prefix Text", "text", { placeholder: "e.g. @" }),
      d("suffix", "Suffix Text", "text", { placeholder: "e.g. .com" }),
      d("leading_icon", "Leading Icon", "select", {
        options: [
          { value: "none", label: "None" },
          { value: "user", label: "User" },
          { value: "tag", label: "Tag" },
          { value: "search", label: "Search" },
        ],
      }),
      d("counter_position", "Counter Position", "segmented", {
        options: [
          { value: "bottom_right", label: "Bottom Right" },
          { value: "top_right", label: "Top Right" },
        ],
      }),
    ],
  },
  {
    type: "long_text",
    label: "Long Text",
    category: "text",
    group: "Text & Identity",
    icon: "AlignLeft",
    description: "Multi-line textarea with auto-expand, character and word counters.",
    aliases: ["textarea", "paragraph_input", "comments", "notes"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { rows: 4, max_rows: 10, auto_expand: false, show_char_counter: true, show_word_counter: false },
    defaultDesign: { inherit_theme: true, width: "full", resize_behavior: "vertical" },
    universal: INPUT_UNIVERSAL,
    specificProperties: [
      c("min_length", "Min Characters", "number", { min: 0, max: 20000 }),
      c("max_length", "Max Characters", "number", { min: 1, max: 20000 }),
      c("rows", "Visible Rows", "slider", { min: 2, max: 14, step: 1 }),
      c("max_rows", "Max Rows", "number", { min: 2, max: 30 }),
      c("auto_expand", "Auto-Expand Height", "toggle"),
      c("show_char_counter", "Character Counter", "toggle"),
      c("show_word_counter", "Word Counter", "toggle"),
    ],
    specificDesign: [
      d("resize_behavior", "Resize Behavior", "segmented", {
        options: [
          { value: "vertical", label: "Vertical" },
          { value: "none", label: "Fixed" },
          { value: "both", label: "Both" },
        ],
      }),
      d("textarea_height", "Min Height (px)", "slider", { min: 80, max: 360, step: 10, unit: "px" }),
      d("counter_style", "Counter Style", "segmented", {
        options: [
          { value: "muted", label: "Muted" },
          { value: "pill", label: "Pill Badge" },
        ],
      }),
    ],
  },
  {
    type: "rich_text",
    label: "Rich Text",
    category: "text",
    group: "Text & Identity",
    icon: "FileEdit",
    description: "Sanitized formatted text editor with configurable toolbar controls.",
    aliases: ["wysiwyg", "formatted", "markdown", "editor"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { allowed_formats: ["bold", "italic", "underline", "headings", "lists", "links"], max_length: 5000, sanitized_paste: true },
    defaultDesign: { inherit_theme: true, width: "full", toolbar_position: "top", editor_height: 180 },
    universal: INPUT_UNIVERSAL,
    specificProperties: [
      c("allowed_formats", "Allowed Formatting", "checkbox_group", {
        options: [
          { value: "bold", label: "Bold" },
          { value: "italic", label: "Italic" },
          { value: "underline", label: "Underline" },
          { value: "headings", label: "Headings" },
          { value: "lists", label: "Lists" },
          { value: "links", label: "Safe Links" },
        ],
      }),
      c("max_length", "Max Content Length", "number", { min: 50, max: 50000 }),
      c("sanitized_paste", "Sanitized Paste (Strip Scripts)", "toggle"),
    ],
    specificDesign: [
      d("toolbar_position", "Toolbar Position", "segmented", {
        options: [
          { value: "top", label: "Top" },
          { value: "bottom", label: "Bottom" },
        ],
      }),
      d("toolbar_bg", "Toolbar Background", "color"),
      d("editor_height", "Editor Height (px)", "slider", { min: 120, max: 420, step: 10, unit: "px" }),
      d("toolbar_icon_size", "Toolbar Size", "segmented", {
        options: [
          { value: "sm", label: "Compact" },
          { value: "md", label: "Standard" },
        ],
      }),
    ],
  },
  {
    type: "masked_code",
    label: "Masked Code",
    category: "text",
    group: "Text & Identity",
    icon: "KeyRound",
    description: "Non-credential segmented or masked reference code input.",
    aliases: ["code", "reference", "pin", "voucher", "mask"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { input_mask: "XXXX-XXXX", code_mode: "alphanumeric", code_length: 6, separator: "-", auto_advance: true, mask_characters: false, allow_reveal: true },
    defaultDesign: { inherit_theme: true, width: "full", segmented_boxes: true, box_size: 44, box_spacing: 8 },
    universal: INPUT_UNIVERSAL,
    specificProperties: [
      c("input_mask", "Input Mask Pattern", "text", { placeholder: "XXXX-XXXX" }),
      c("code_mode", "Character Mode", "segmented", {
        options: [
          { value: "numeric", label: "Numeric" },
          { value: "alphanumeric", label: "Alphanumeric" },
        ],
      }),
      c("code_length", "Code Length", "slider", { min: 4, max: 12, step: 1 }),
      c("separator", "Separator", "text", { placeholder: "-" }),
      c("auto_advance", "Auto-Advance Focus", "toggle"),
      c("mask_characters", "Mask Characters", "toggle"),
      c("allow_reveal", "Allow Reveal Toggle", "toggle"),
    ],
    specificDesign: [
      d("segmented_boxes", "Segmented Input Boxes", "toggle"),
      d("box_size", "Box Size (px)", "slider", { min: 32, max: 64, step: 2, unit: "px" }),
      d("box_spacing", "Box Spacing (px)", "slider", { min: 4, max: 20, step: 2, unit: "px" }),
      d("active_segment_color", "Active Segment Border", "color"),
    ],
  },
  {
    type: "email",
    label: "Email",
    category: "contact",
    group: "Text & Identity",
    icon: "Mail",
    description: "Validated email address with domain allow/block lists and confirmation.",
    aliases: ["mail", "e-mail", "contact"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { normalize_lowercase: true, require_confirmation: false, block_disposable: false },
    defaultDesign: { inherit_theme: true, width: "full", show_email_icon: true, confirmation_layout: "stacked" },
    universal: INPUT_UNIVERSAL,
    specificProperties: [
      c("allowed_domains", "Allowed Domains", "tags", { placeholder: "company.com, org.in" }),
      c("blocked_domains", "Blocked Domains", "tags", { placeholder: "tempmail.com" }),
      c("require_confirmation", "Require Confirmation Input", "toggle"),
      c("normalize_lowercase", "Normalize to Lowercase", "toggle"),
      c("block_disposable", "Flag Disposable Domains", "toggle"),
    ],
    specificDesign: [
      d("show_email_icon", "Show Email Icon", "toggle"),
      d("domain_suffix", "Domain Suffix Hint", "text", { placeholder: "@company.com" }),
      d("confirmation_layout", "Confirmation Layout", "segmented", {
        options: [
          { value: "stacked", label: "Stacked" },
          { value: "side_by_side", label: "Side by Side" },
        ],
      }),
    ],
  },
  {
    type: "phone",
    label: "Phone",
    category: "contact",
    group: "Text & Identity",
    icon: "Phone",
    description: "International or national phone input with country code and extension.",
    aliases: ["mobile", "telephone", "whatsapp", "sms"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { default_country: "IN", show_country_selector: true, phone_format: "international", allow_extension: false },
    defaultDesign: { inherit_theme: true, width: "full", show_flag: true, country_code_layout: "combined" },
    universal: INPUT_UNIVERSAL,
    specificProperties: [
      c("default_country", "Default Country", "select", {
        options: [
          { value: "IN", label: "India (+91)" },
          { value: "US", label: "United States (+1)" },
          { value: "GB", label: "United Kingdom (+44)" },
          { value: "SG", label: "Singapore (+65)" },
          { value: "AE", label: "UAE (+971)" },
        ],
      }),
      c("show_country_selector", "Country Code Selector", "toggle"),
      c("phone_format", "Format Mode", "segmented", {
        options: [
          { value: "international", label: "International" },
          { value: "national", label: "National" },
        ],
      }),
      c("allow_extension", "Allow Extension", "toggle"),
    ],
    specificDesign: [
      d("show_flag", "Show Country Flag", "toggle"),
      d("country_code_layout", "Code Layout", "segmented", {
        options: [
          { value: "combined", label: "Combined" },
          { value: "separated", label: "Separated" },
        ],
      }),
    ],
  },
  {
    type: "url",
    label: "Website URL",
    category: "contact",
    group: "Text & Identity",
    icon: "Link2",
    description: "Validated URL input with protocol rules and domain filtering.",
    aliases: ["website", "link", "portfolio", "homepage"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { allowed_protocols: ["https", "http"], auto_https: true, max_length: 2048 },
    defaultDesign: { inherit_theme: true, width: "full", show_link_icon: true, show_protocol_prefix: true },
    universal: INPUT_UNIVERSAL,
    specificProperties: [
      c("allowed_protocols", "Allowed Protocols", "checkbox_group", {
        options: [
          { value: "https", label: "HTTPS" },
          { value: "http", label: "HTTP" },
        ],
      }),
      c("auto_https", "Auto-Prefix https://", "toggle"),
      c("allowed_domains", "Allowed Domains", "tags", { placeholder: "github.com, linkedin.com" }),
      c("blocked_domains", "Blocked Domains", "tags", { placeholder: "spam.example" }),
      c("max_length", "Max URL Length", "number", { min: 20, max: 4096 }),
    ],
    specificDesign: [
      d("show_link_icon", "Show Link Icon", "toggle"),
      d("show_protocol_prefix", "Show https:// Prefix Badge", "toggle"),
      d("validation_indicator", "Show Valid Checkmark", "toggle"),
    ],
  },

  /* ===================== CATEGORY B — Numeric & Calculation (7) ===================== */
  {
    type: "number",
    label: "Number",
    category: "numeric",
    group: "Numeric & Calculation",
    icon: "Hash",
    description: "Whole or signed numeric input with min/max bounds and step controls.",
    aliases: ["integer", "count", "age", "numeric"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { step: 1, integer_only: true, allow_negative: true },
    defaultDesign: { inherit_theme: true, width: "full", show_steppers: true, numeric_align: "left" },
    universal: INPUT_UNIVERSAL,
    specificProperties: [
      c("min", "Minimum Value", "number"),
      c("max", "Maximum Value", "number"),
      c("step", "Step Increment", "number", { min: 1 }),
      c("integer_only", "Integer Only", "toggle"),
      c("allow_negative", "Allow Negative Numbers", "toggle"),
    ],
    specificDesign: [
      d("show_steppers", "Show +/- Stepper Controls", "toggle"),
      d("numeric_align", "Number Alignment", "segmented", {
        options: [
          { value: "left", label: "Left" },
          { value: "center", label: "Center" },
          { value: "right", label: "Right" },
        ],
      }),
      d("unit_suffix", "Unit Suffix", "text", { placeholder: "e.g. kg, seats" }),
    ],
  },
  {
    type: "decimal",
    label: "Decimal",
    category: "numeric",
    group: "Numeric & Calculation",
    icon: "Percent",
    description: "High-precision decimal number with rounding and locale formatting.",
    aliases: ["float", "precision", "measurement"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { decimal_precision: 2, rounding_mode: "half_up", step: 0.01, locale_format: "en-IN" },
    defaultDesign: { inherit_theme: true, width: "full", numeric_align: "right" },
    universal: INPUT_UNIVERSAL,
    specificProperties: [
      c("decimal_precision", "Decimal Precision", "slider", { min: 1, max: 6, step: 1 }),
      c("rounding_mode", "Rounding Behavior", "select", {
        options: [
          { value: "half_up", label: "Standard (Half Up)" },
          { value: "floor", label: "Round Down" },
          { value: "ceil", label: "Round Up" },
        ],
      }),
      c("min", "Minimum", "number"),
      c("max", "Maximum", "number"),
      c("step", "Step", "number", { step: 0.01 }),
    ],
    specificDesign: [
      d("numeric_align", "Numeric Alignment", "segmented", {
        options: [
          { value: "left", label: "Left" },
          { value: "right", label: "Right" },
        ],
      }),
      d("prefix", "Prefix", "text"),
      d("suffix", "Suffix", "text"),
      d("show_precision_hint", "Show Precision Hint", "toggle"),
    ],
  },
  {
    type: "currency",
    label: "Currency (INR/USD)",
    category: "numeric",
    group: "Numeric & Calculation",
    icon: "IndianRupee",
    description: "Monetary input supporting INR, USD, EUR with regional number grouping.",
    aliases: ["money", "price", "amount", "inr", "usd", "budget"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { currency: "INR", decimal_precision: 2, number_format_system: "indian" },
    defaultDesign: { inherit_theme: true, width: "full", currency_symbol_position: "prefix", numeric_align: "left" },
    universal: INPUT_UNIVERSAL,
    specificProperties: [
      c("currency", "Currency", "select", {
        options: [
          { value: "INR", label: "INR (₹)" },
          { value: "USD", label: "USD ($)" },
          { value: "EUR", label: "EUR (€)" },
          { value: "GBP", label: "GBP (£)" },
        ],
      }),
      c("decimal_precision", "Decimal Precision", "slider", { min: 0, max: 4, step: 1 }),
      c("min", "Minimum Amount", "number"),
      c("max", "Maximum Amount", "number"),
      c("number_format_system", "Number Grouping", "segmented", {
        options: [
          { value: "indian", label: "Indian (1,00,000)" },
          { value: "international", label: "Intl (100,000)" },
        ],
      }),
    ],
    specificDesign: [
      d("currency_symbol_position", "Symbol Position", "segmented", {
        options: [
          { value: "prefix", label: "Prefix (₹100)" },
          { value: "suffix", label: "Suffix (100 ₹)" },
        ],
      }),
      d("numeric_align", "Alignment", "segmented", {
        options: [
          { value: "left", label: "Left" },
          { value: "right", label: "Right" },
        ],
      }),
    ],
  },
  {
    type: "percentage",
    label: "Percentage",
    category: "numeric",
    group: "Numeric & Calculation",
    icon: "Percent",
    description: "Percentage input with optional slider and visual progress bar.",
    aliases: ["percent", "ratio", "discount", "rate"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { min: 0, max: 100, decimal_precision: 0, step: 1 },
    defaultDesign: { inherit_theme: true, width: "full", percent_symbol_position: "suffix", display_mode: "input", show_visual_bar: true },
    universal: INPUT_UNIVERSAL,
    specificProperties: [
      c("min", "Min %", "number", { min: 0, max: 100 }),
      c("max", "Max %", "number", { min: 1, max: 1000 }),
      c("decimal_precision", "Decimal Precision", "slider", { min: 0, max: 2, step: 1 }),
      c("step", "Step", "number", { min: 1 }),
    ],
    specificDesign: [
      d("display_mode", "Input Mode", "segmented", {
        options: [
          { value: "input", label: "Number Input" },
          { value: "slider", label: "Slider" },
        ],
      }),
      d("percent_symbol_position", "% Position", "segmented", {
        options: [
          { value: "suffix", label: "Suffix (50%)" },
          { value: "prefix", label: "Prefix (%50)" },
        ],
      }),
      d("show_visual_bar", "Show Visual Percentage Bar", "toggle"),
    ],
  },
  {
    type: "quantity",
    label: "Quantity Selector",
    category: "numeric",
    group: "Numeric & Calculation",
    icon: "PlusCircle",
    description: "Interactive +/- stepper with min/max bounds and stock limit support.",
    aliases: ["stepper", "counter", "units", "items"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { min: 1, max: 100, step: 1, default_value: 1 },
    defaultDesign: { inherit_theme: true, width: "half", button_style: "outlined", button_size: "md", orientation: "horizontal" },
    universal: CHOICE_UNIVERSAL,
    specificProperties: [
      c("min", "Minimum Quantity", "number", { min: 0 }),
      c("max", "Maximum Quantity", "number", { min: 1 }),
      c("step", "Increment Step", "number", { min: 1 }),
      c("stock_dataset_id", "Authorized Stock Dataset", "dataset"),
    ],
    specificDesign: [
      d("button_style", "Button Style", "segmented", {
        options: [
          { value: "outlined", label: "Outlined" },
          { value: "filled", label: "Filled" },
        ],
      }),
      d("button_size", "Button Size", "segmented", {
        options: [
          { value: "sm", label: "Small" },
          { value: "md", label: "Medium" },
          { value: "lg", label: "Large" },
        ],
      }),
      d("orientation", "Orientation", "segmented", {
        options: [
          { value: "horizontal", label: "Horizontal" },
          { value: "vertical", label: "Vertical" },
        ],
      }),
    ],
  },
  {
    type: "calculated",
    label: "Calculated Field",
    category: "logic",
    group: "Numeric & Calculation",
    icon: "Calculator",
    description: "Read-only computed result built from safe AST field expressions.",
    aliases: ["total", "sum", "compute", "subtotal"],
    hasInput: false,
    schemaVersion: "2.0",
    defaultConfig: { formula: "quantity * 100", operation: "custom", decimal_precision: 2, empty_value_handling: "zero" },
    defaultDesign: { inherit_theme: true, width: "full", result_card_style: "tinted", result_font_size: "lg" },
    universal: { ...CONTENT_UNIVERSAL, general: true },
    specificProperties: [
      c("operation", "Calculation Mode", "select", {
        options: [
          { value: "custom", label: "Custom Safe Expression" },
          { value: "sum", label: "Sum of Fields" },
          { value: "multiply", label: "Product of Fields" },
          { value: "average", label: "Average" },
        ],
      }),
      c("formula", "Safe Expression (AST)", "formula", { placeholder: "quantity * unit_price" }),
      c("decimal_precision", "Decimal Precision", "slider", { min: 0, max: 4, step: 1 }),
      c("empty_value_handling", "Empty Value Handling", "segmented", {
        options: [
          { value: "zero", label: "Treat as 0" },
          { value: "blank", label: "Show Dash" },
        ],
      }),
    ],
    specificDesign: [
      d("result_card_style", "Result Card Style", "segmented", {
        options: [
          { value: "tinted", label: "Tinted Card" },
          { value: "bordered", label: "Bordered" },
          { value: "plain", label: "Plain" },
        ],
      }),
      d("result_bg_color", "Result Highlight Color", "color"),
      d("prefix", "Result Prefix", "text", { placeholder: "₹" }),
      d("suffix", "Result Suffix", "text", { placeholder: "total" }),
    ],
  },
  {
    type: "formula",
    label: "Formula Field",
    category: "logic",
    group: "Numeric & Calculation",
    icon: "Sigma",
    description: "Safe AST formula editor with math functions, test values, and live preview.",
    aliases: ["expression", "math", "ast", "derived"],
    hasInput: false,
    schemaVersion: "2.0",
    defaultConfig: { formula: "", decimal_precision: 2, show_formula_in_editor: true },
    defaultDesign: { inherit_theme: true, width: "full", result_card_style: "bordered", numeric_align: "right" },
    universal: { ...CONTENT_UNIVERSAL, general: true },
    specificProperties: [
      c("formula", "Safe AST Formula", "formula", { placeholder: "round(price * quantity * 1.18, 2)" }),
      c("decimal_precision", "Decimal Precision", "slider", { min: 0, max: 4, step: 1 }),
      c("show_formula_in_editor", "Show Formula in Studio", "toggle"),
    ],
    specificDesign: [
      d("result_card_style", "Result Card Style", "segmented", {
        options: [
          { value: "bordered", label: "Bordered" },
          { value: "tinted", label: "Tinted" },
        ],
      }),
      d("prefix", "Prefix", "text"),
      d("suffix", "Suffix", "text"),
      d("numeric_align", "Result Alignment", "segmented", {
        options: [
          { value: "left", label: "Left" },
          { value: "right", label: "Right" },
        ],
      }),
    ],
  },

  /* ===================== CATEGORY C — Choice & Selection (8) ===================== */
  {
    type: "single_choice",
    label: "Single Choice",
    category: "choice",
    group: "Choice & Selection",
    icon: "CircleDot",
    description: "Single-select radio buttons or visual option cards with Other option.",
    aliases: ["radio", "select_one", "options"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { options: ["Option A", "Option B"], randomize_options: false, allow_other: false },
    defaultDesign: { inherit_theme: true, width: "full", choice_style: "cards", orientation: "vertical", option_spacing: 8 },
    universal: CHOICE_UNIVERSAL,
    specificProperties: [
      c("options", "Choice Options", "options"),
      c("randomize_options", "Randomize Option Order", "toggle"),
      c("allow_other", "Include 'Other' Option", "toggle"),
    ],
    specificDesign: [
      d("choice_style", "Presentation Style", "segmented", {
        options: [
          { value: "cards", label: "Button Cards" },
          { value: "radio", label: "Radio List" },
        ],
      }),
      d("orientation", "Layout Direction", "segmented", {
        options: [
          { value: "vertical", label: "Vertical" },
          { value: "horizontal", label: "Horizontal" },
        ],
      }),
      d("selected_color", "Selected Accent Color", "color"),
      d("option_spacing", "Option Spacing (px)", "slider", { min: 4, max: 20, step: 2, unit: "px" }),
    ],
  },
  {
    type: "multiple_choice",
    label: "Multiple Choice",
    category: "choice",
    group: "Choice & Selection",
    icon: "CheckSquare",
    description: "Multi-select checkboxes or cards with min/max selection limits.",
    aliases: ["checkbox", "checkboxes", "multi_select"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { options: ["Option A", "Option B", "Option C"], allow_select_all: false, allow_other: false },
    defaultDesign: { inherit_theme: true, width: "full", choice_style: "cards", columns: 1, checkbox_size: "md" },
    universal: CHOICE_UNIVERSAL,
    specificProperties: [
      c("options", "Choice Options", "options"),
      c("min_selections", "Min Selections", "number", { min: 0 }),
      c("max_selections", "Max Selections", "number", { min: 1 }),
      c("allow_select_all", "Show 'Select All'", "toggle"),
      c("allow_other", "Include 'Other' Option", "toggle"),
    ],
    specificDesign: [
      d("choice_style", "Presentation Style", "segmented", {
        options: [
          { value: "cards", label: "Selectable Cards" },
          { value: "checkbox", label: "Checkboxes" },
        ],
      }),
      d("columns", "Columns", "segmented", {
        options: [
          { value: "1", label: "1 Col" },
          { value: "2", label: "2 Cols" },
          { value: "3", label: "3 Cols" },
        ],
      }),
      d("selected_color", "Selected Color", "color"),
    ],
  },
  {
    type: "dropdown",
    label: "Dropdown",
    category: "choice",
    group: "Choice & Selection",
    icon: "ChevronDown",
    description: "Classic select dropdown with optional groups and clearable state.",
    aliases: ["select", "combobox", "menu"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { options: ["Choice 1", "Choice 2"], clearable: true },
    defaultDesign: { inherit_theme: true, width: "full", input_height: "md" },
    universal: INPUT_UNIVERSAL,
    specificProperties: [
      c("options", "Dropdown Options", "options"),
      c("clearable", "Clearable Selection", "toggle"),
    ],
    specificDesign: [
      d("input_height", "Dropdown Height", "segmented", {
        options: [
          { value: "sm", label: "Compact" },
          { value: "md", label: "Medium" },
          { value: "lg", label: "Large" },
        ],
      }),
      d("selected_item_color", "Selected Accent", "color"),
    ],
  },
  {
    type: "searchable_dropdown",
    label: "Searchable Dropdown",
    category: "choice",
    group: "Choice & Selection",
    icon: "Search",
    description: "Filterable option selector with partial/exact matching and empty state.",
    aliases: ["autocomplete", "typeahead", "filter_select"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { options: ["Bengaluru", "Mysuru", "Mumbai", "Delhi"], min_search_length: 0, match_mode: "partial", empty_message: "No matching options" },
    defaultDesign: { inherit_theme: true, width: "full", highlight_matches: true, max_menu_height: 220 },
    universal: INPUT_UNIVERSAL,
    specificProperties: [
      c("options", "Searchable Options", "options"),
      c("min_search_length", "Min Search Characters", "number", { min: 0, max: 5 }),
      c("match_mode", "Match Mode", "segmented", {
        options: [
          { value: "partial", label: "Partial" },
          { value: "exact", label: "Exact Prefix" },
        ],
      }),
      c("empty_message", "Empty Results Message", "text", { placeholder: "No matching options" }),
    ],
    specificDesign: [
      d("highlight_matches", "Highlight Search Matches", "toggle"),
      d("max_menu_height", "Max List Height (px)", "slider", { min: 120, max: 360, step: 20, unit: "px" }),
    ],
  },
  {
    type: "dynamic_dropdown",
    label: "Dynamic Dataset Dropdown",
    category: "choice",
    group: "Choice & Selection",
    icon: "Database",
    description: "Options dynamically hydrated from an authorized Data Studio table.",
    aliases: ["dataset", "lookup", "table_select", "dynamic"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { options: ["Record 1", "Record 2"], result_limit: 50, refresh_mode: "on_load" },
    defaultDesign: { inherit_theme: true, width: "full", show_record_meta: false },
    universal: INPUT_UNIVERSAL,
    specificProperties: [
      c("dataset_table_id", "Data Studio Table", "dataset"),
      c("label_column", "Label Column Key", "text", { placeholder: "name" }),
      c("value_column", "Value Column Key", "text", { placeholder: "id" }),
      c("result_limit", "Result Limit", "number", { min: 5, max: 500 }),
      c("options", "Fallback Options", "options"),
    ],
    specificDesign: [
      d("show_record_meta", "Show Record Metadata Badge", "toggle"),
    ],
  },
  {
    type: "dependent_dropdown",
    label: "Dependent Dropdown",
    category: "choice",
    group: "Choice & Selection",
    icon: "GitBranch",
    description: "Cascading dropdown whose options filter dynamically from a parent field.",
    aliases: ["cascading", "chained", "conditional_select"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { options: ["Sub-option 1", "Sub-option 2"], parent_child_map: {}, reset_on_parent_change: true },
    defaultDesign: { inherit_theme: true, width: "full", show_dependency_badge: true },
    universal: INPUT_UNIVERSAL,
    specificProperties: [
      c("parent_field_key", "Parent Field Key", "text", { placeholder: "e.g. country_1" }),
      c("reset_on_parent_change", "Reset When Parent Changes", "toggle"),
      c("options", "Default / Fallback Options", "options"),
    ],
    specificDesign: [
      d("show_dependency_badge", "Show Parent Dependency Badge", "toggle"),
    ],
  },
  {
    type: "image_choice",
    label: "Image Choices",
    category: "choice",
    group: "Choice & Selection",
    icon: "Image",
    description: "Visual image card picker supporting single or multiple selection.",
    aliases: ["picture_choice", "visual_select", "gallery_choice"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { options: ["Design A", "Design B"], selection_mode: "single" },
    defaultDesign: { inherit_theme: true, width: "full", image_aspect_ratio: "16/9", grid_columns: 2, image_fit: "cover", caption_position: "below" },
    universal: CHOICE_UNIVERSAL,
    specificProperties: [
      c("options", "Image Option Labels", "options"),
      c("selection_mode", "Selection Mode", "segmented", {
        options: [
          { value: "single", label: "Single" },
          { value: "multiple", label: "Multiple" },
        ],
      }),
      c("min_selections", "Min Selections", "number", { min: 0 }),
      c("max_selections", "Max Selections", "number", { min: 1 }),
    ],
    specificDesign: [
      d("grid_columns", "Grid Columns", "segmented", {
        options: [
          { value: "2", label: "2 Cols" },
          { value: "3", label: "3 Cols" },
          { value: "4", label: "4 Cols" },
        ],
      }),
      d("image_aspect_ratio", "Aspect Ratio", "segmented", {
        options: [
          { value: "16/9", label: "16:9" },
          { value: "4/3", label: "4:3" },
          { value: "1/1", label: "1:1" },
        ],
      }),
      d("image_fit", "Image Fit", "segmented", {
        options: [
          { value: "cover", label: "Cover" },
          { value: "contain", label: "Contain" },
        ],
      }),
      d("caption_position", "Caption Position", "segmented", {
        options: [
          { value: "below", label: "Below" },
          { value: "overlay", label: "Overlay" },
        ],
      }),
    ],
  },
  {
    type: "product_choice",
    label: "Product Choices",
    category: "choice",
    group: "Choice & Selection",
    icon: "ShoppingBag",
    description: "Product catalog selector with SKU, price, variants, and quantity limits.",
    aliases: ["catalog", "items", "sku", "store", "order"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { options: ["Starter Plan", "Pro Suite"], currency: "INR", allow_quantity: false, max_quantity: 10 },
    defaultDesign: { inherit_theme: true, width: "full", card_layout: "grid", image_aspect_ratio: "4/3" },
    universal: CHOICE_UNIVERSAL,
    specificProperties: [
      c("options", "Product Items", "options"),
      c("currency", "Currency", "select", {
        options: [
          { value: "INR", label: "INR (₹)" },
          { value: "USD", label: "USD ($)" },
          { value: "EUR", label: "EUR (€)" },
        ],
      }),
      c("allow_quantity", "Allow Quantity Selection", "toggle"),
      c("max_quantity", "Max Quantity per Item", "number", { min: 1, max: 100 }),
      c("dataset_table_id", "Authorized Product Catalog", "dataset"),
    ],
    specificDesign: [
      d("card_layout", "Card Layout", "segmented", {
        options: [
          { value: "grid", label: "Grid" },
          { value: "list", label: "List" },
        ],
      }),
      d("selected_color", "Selected Card Accent", "color"),
    ],
  },

  /* ===================== CATEGORY D — Geographic & Address (6) ===================== */
  {
    type: "country",
    label: "Country",
    category: "location",
    group: "Geographic & Address",
    icon: "Globe",
    description: "Country selector with search, flag display, and ISO or name output.",
    aliases: ["nation", "geo", "region"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { default_country: "India", output_format: "name", searchable: true },
    defaultDesign: { inherit_theme: true, width: "half", show_flag: true },
    universal: INPUT_UNIVERSAL,
    specificProperties: [
      c("default_country", "Default Country", "text", { placeholder: "India" }),
      c("allowed_countries", "Restrict Countries", "tags", { placeholder: "India, United States" }),
      c("output_format", "Output Format", "segmented", {
        options: [
          { value: "name", label: "Full Name" },
          { value: "iso2", label: "ISO Code" },
        ],
      }),
      c("searchable", "Enable Search", "toggle"),
    ],
    specificDesign: [
      d("show_flag", "Show Globe / Flag Icon", "toggle"),
    ],
  },
  {
    type: "state",
    label: "State / Province",
    category: "location",
    group: "Geographic & Address",
    icon: "Map",
    description: "Region selector optionally linked to a Country field with manual fallback.",
    aliases: ["province", "region", "territory"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { allow_manual_entry: true },
    defaultDesign: { inherit_theme: true, width: "half" },
    universal: INPUT_UNIVERSAL,
    specificProperties: [
      c("linked_country_field", "Linked Country Field Key", "text", { placeholder: "country_1" }),
      c("allowed_regions", "Allowed Regions", "tags", { placeholder: "Karnataka, Maharashtra" }),
      c("allow_manual_entry", "Manual Entry Fallback", "toggle"),
    ],
    specificDesign: [],
  },
  {
    type: "city",
    label: "City",
    category: "location",
    group: "Geographic & Address",
    icon: "Building2",
    description: "City selector with optional country/state dependency and manual fallback.",
    aliases: ["town", "municipality", "locality"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { searchable: true, allow_manual_entry: true },
    defaultDesign: { inherit_theme: true, width: "half", show_location_icon: true },
    universal: INPUT_UNIVERSAL,
    specificProperties: [
      c("linked_country_field", "Linked Country Field", "text", { placeholder: "country_1" }),
      c("linked_state_field", "Linked State Field", "text", { placeholder: "state_1" }),
      c("allow_manual_entry", "Manual Entry Fallback", "toggle"),
    ],
    specificDesign: [
      d("show_location_icon", "Show Location Pin Icon", "toggle"),
    ],
  },
  {
    type: "postal_code",
    label: "Postal / PIN Code",
    category: "location",
    group: "Geographic & Address",
    icon: "MapPin",
    description: "Country-aware postal / PIN / ZIP code with format validation.",
    aliases: ["pin", "pincode", "zip", "zipcode"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { linked_country: "IN", min_length: 5, max_length: 10, code_mode: "numeric" },
    defaultDesign: { inherit_theme: true, width: "half" },
    universal: INPUT_UNIVERSAL,
    specificProperties: [
      c("linked_country", "Format Country", "select", {
        options: [
          { value: "IN", label: "India PIN (6 digits)" },
          { value: "US", label: "US ZIP (5 digits)" },
          { value: "GB", label: "UK Postcode" },
          { value: "ANY", label: "International" },
        ],
      }),
      c("min_length", "Min Length", "number", { min: 3, max: 12 }),
      c("max_length", "Max Length", "number", { min: 3, max: 16 }),
      c("code_mode", "Character Mode", "segmented", {
        options: [
          { value: "numeric", label: "Numeric" },
          { value: "alphanumeric", label: "Alphanumeric" },
        ],
      }),
    ],
    specificDesign: [
      d("prefix", "Prefix Label", "text", { placeholder: "PIN" }),
    ],
  },
  {
    type: "address",
    label: "Full Address",
    category: "location",
    group: "Geographic & Address",
    icon: "Home",
    description: "Structured multi-part postal address with per-component required rules.",
    aliases: ["street", "shipping", "billing_address", "residence"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { enabled_components: ["line1", "line2", "city", "state", "postal", "country"], required_components: ["line1", "city", "postal"] },
    defaultDesign: { inherit_theme: true, width: "full", address_columns: 2, density: "comfortable", show_sub_labels: true },
    universal: CHOICE_UNIVERSAL,
    specificProperties: [
      c("enabled_components", "Enabled Components", "checkbox_group", {
        options: [
          { value: "line1", label: "Address Line 1" },
          { value: "line2", label: "Address Line 2" },
          { value: "city", label: "City" },
          { value: "state", label: "State / Province" },
          { value: "postal", label: "Postal / PIN" },
          { value: "country", label: "Country" },
        ],
      }),
      c("required_components", "Required Components", "checkbox_group", {
        options: [
          { value: "line1", label: "Line 1" },
          { value: "city", label: "City" },
          { value: "state", label: "State" },
          { value: "postal", label: "Postal" },
          { value: "country", label: "Country" },
        ],
      }),
    ],
    specificDesign: [
      d("address_columns", "Column Layout", "segmented", {
        options: [
          { value: "1", label: "Single Column" },
          { value: "2", label: "2 Columns" },
        ],
      }),
      d("show_sub_labels", "Show Sub-Field Labels", "toggle"),
      d("density", "Density", "segmented", {
        options: [
          { value: "compact", label: "Compact" },
          { value: "comfortable", label: "Expanded" },
        ],
      }),
    ],
  },
  {
    type: "location_consent",
    label: "Consent-Based Location",
    category: "location",
    group: "Geographic & Address",
    icon: "Navigation",
    description: "Explicitly consented geolocation capture with manual coordinate fallback.",
    aliases: ["gps", "coordinates", "geolocation", "map_pin"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { consent_text: "I consent to sharing my approximate coordinates for this submission.", high_accuracy: false, allow_manual_fallback: true, coordinate_precision: 4 },
    defaultDesign: { inherit_theme: true, width: "full", map_preview_height: 140, show_coordinates: true },
    universal: CHOICE_UNIVERSAL,
    specificProperties: [
      c("consent_text", "Explicit Consent Text", "textarea"),
      c("high_accuracy", "Request High Accuracy GPS", "toggle"),
      c("allow_manual_fallback", "Allow Manual Coordinate Entry", "toggle"),
      c("coordinate_precision", "Coordinate Decimal Precision", "slider", { min: 2, max: 6, step: 1 }),
    ],
    specificDesign: [
      d("permission_button_label", "Permission Button Label", "text", { placeholder: "Share Location" }),
      d("show_coordinates", "Display Captured Coordinates", "toggle"),
    ],
  },

  /* ===================== CATEGORY E — Date, Time & Scheduling (6) ===================== */
  {
    type: "date",
    label: "Date",
    category: "datetime",
    group: "Date, Time & Scheduling",
    icon: "Calendar",
    description: "Date picker with min/max bounds, past/future locks, and weekday blocks.",
    aliases: ["dob", "birthday", "day", "calendar"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { date_format: "YYYY-MM-DD", disable_past: false, disable_future: false },
    defaultDesign: { inherit_theme: true, width: "half", show_calendar_icon: true },
    universal: INPUT_UNIVERSAL,
    specificProperties: [
      c("date_format", "Display Format", "select", {
        options: [
          { value: "YYYY-MM-DD", label: "YYYY-MM-DD (ISO)" },
          { value: "DD/MM/YYYY", label: "DD/MM/YYYY (India/UK)" },
          { value: "MM/DD/YYYY", label: "MM/DD/YYYY (US)" },
        ],
      }),
      c("min_date", "Earliest Date", "text", { placeholder: "YYYY-MM-DD" }),
      c("max_date", "Latest Date", "text", { placeholder: "YYYY-MM-DD" }),
      c("disable_past", "Disable Past Dates", "toggle"),
      c("disable_future", "Disable Future Dates", "toggle"),
    ],
    specificDesign: [
      d("show_calendar_icon", "Show Calendar Icon", "toggle"),
      d("selected_color", "Selected Date Accent", "color"),
    ],
  },
  {
    type: "time",
    label: "Time",
    category: "datetime",
    group: "Date, Time & Scheduling",
    icon: "Clock",
    description: "Time selector with 12h/24h format, min/max bounds, and minute step.",
    aliases: ["clock", "hour", "schedule_time"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { time_format: "24h", minute_interval: 15, timezone: "Asia/Kolkata" },
    defaultDesign: { inherit_theme: true, width: "half", show_clock_icon: true },
    universal: INPUT_UNIVERSAL,
    specificProperties: [
      c("time_format", "Clock Format", "segmented", {
        options: [
          { value: "12h", label: "12-Hour" },
          { value: "24h", label: "24-Hour" },
        ],
      }),
      c("min_time", "Earliest Time", "text", { placeholder: "09:00" }),
      c("max_time", "Latest Time", "text", { placeholder: "18:00" }),
      c("minute_interval", "Minute Step", "select", {
        options: [
          { value: "5", label: "5 min" },
          { value: "15", label: "15 min" },
          { value: "30", label: "30 min" },
        ],
      }),
      c("timezone", "Timezone", "text", { placeholder: "Asia/Kolkata" }),
    ],
    specificDesign: [
      d("show_clock_icon", "Show Clock Icon", "toggle"),
    ],
  },
  {
    type: "datetime",
    label: "Date & Time",
    category: "datetime",
    group: "Date, Time & Scheduling",
    icon: "CalendarClock",
    description: "Combined or split date and time selector with timezone support.",
    aliases: ["timestamp", "meeting_time", "event_time"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { timezone: "Asia/Kolkata", minute_interval: 15 },
    defaultDesign: { inherit_theme: true, width: "full", datetime_layout: "combined" },
    universal: INPUT_UNIVERSAL,
    specificProperties: [
      c("timezone", "Timezone", "text", { placeholder: "Asia/Kolkata" }),
      c("minute_interval", "Time Interval (min)", "number", { min: 1, max: 60 }),
    ],
    specificDesign: [
      d("datetime_layout", "Input Layout", "segmented", {
        options: [
          { value: "combined", label: "Combined" },
          { value: "separated", label: "Split Date + Time" },
        ],
      }),
    ],
  },
  {
    type: "date_range",
    label: "Date Range",
    category: "datetime",
    group: "Date, Time & Scheduling",
    icon: "CalendarRange",
    description: "Start and end date selector with min/max duration validation.",
    aliases: ["period", "check_in", "stay", "leave_dates"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { min_duration_days: 1, start_label: "Start Date", end_label: "End Date" },
    defaultDesign: { inherit_theme: true, width: "full", range_layout: "side_by_side", show_duration_summary: true },
    universal: CHOICE_UNIVERSAL,
    specificProperties: [
      c("start_label", "Start Label", "text", { placeholder: "Start Date" }),
      c("end_label", "End Label", "text", { placeholder: "End Date" }),
      c("min_duration_days", "Min Duration (Days)", "number", { min: 0 }),
      c("max_duration_days", "Max Duration (Days)", "number", { min: 1 }),
    ],
    specificDesign: [
      d("range_layout", "Layout", "segmented", {
        options: [
          { value: "side_by_side", label: "Side by Side" },
          { value: "stacked", label: "Stacked" },
        ],
      }),
      d("show_duration_summary", "Show Duration Summary Pill", "toggle"),
    ],
  },
  {
    type: "appointment",
    label: "Appointment Slot",
    category: "datetime",
    group: "Date, Time & Scheduling",
    icon: "CalendarCheck",
    description: "Bookable time slot picker with duration, buffer, capacity, and timezone.",
    aliases: ["booking", "slot", "consultation", "interview"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { options: ["10:00 AM", "02:00 PM", "04:30 PM"], duration_minutes: 30, buffer_minutes: 10, slot_capacity: 1, notice_hours: 2, timezone: "Asia/Kolkata" },
    defaultDesign: { inherit_theme: true, width: "full", slot_layout: "grid", show_booking_summary: true },
    universal: CHOICE_UNIVERSAL,
    specificProperties: [
      c("options", "Available Time Slots", "options"),
      c("duration_minutes", "Duration (min)", "number", { min: 10, max: 240 }),
      c("buffer_minutes", "Buffer Time (min)", "number", { min: 0, max: 60 }),
      c("slot_capacity", "Capacity per Slot", "number", { min: 1, max: 50 }),
      c("notice_hours", "Min Notice (hours)", "number", { min: 0, max: 168 }),
      c("timezone", "Timezone", "text", { placeholder: "Asia/Kolkata" }),
    ],
    specificDesign: [
      d("slot_layout", "Slot Layout", "segmented", {
        options: [
          { value: "grid", label: "Card Grid" },
          { value: "list", label: "List" },
        ],
      }),
      d("selected_color", "Selected Slot Color", "color"),
      d("show_booking_summary", "Show Booking Summary", "toggle"),
    ],
  },
  {
    type: "availability",
    label: "Availability Scheduler",
    category: "datetime",
    group: "Date, Time & Scheduling",
    icon: "CalendarDays",
    description: "Multi-slot weekly availability grid with exception dates and max bookings.",
    aliases: ["schedule", "hours", "weekly", "shifts"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { weekly_days: ["Mon", "Tue", "Wed", "Thu", "Fri"], time_windows: ["Morning", "Afternoon", "Evening"], recurring: true, max_bookings: 5, timezone: "Asia/Kolkata" },
    defaultDesign: { inherit_theme: true, width: "full", show_legend: true },
    universal: CHOICE_UNIVERSAL,
    specificProperties: [
      c("weekly_days", "Weekly Days", "tags", { placeholder: "Mon, Tue, Wed, Thu, Fri" }),
      c("time_windows", "Time Windows", "tags", { placeholder: "Morning, Afternoon, Evening" }),
      c("max_bookings", "Max Selectable Slots", "number", { min: 1, max: 35 }),
      c("timezone", "Timezone", "text", { placeholder: "Asia/Kolkata" }),
    ],
    specificDesign: [
      d("block_color", "Active Block Color", "color"),
      d("show_legend", "Show Availability Legend", "toggle"),
    ],
  },

  /* ===================== CATEGORY F — Ratings, Feedback & Surveys (9) ===================== */
  {
    type: "slider",
    label: "Slider",
    category: "scale",
    group: "Ratings & Surveys",
    icon: "Sliders",
    description: "Interactive range slider with step, tick labels, and live value badge.",
    aliases: ["range", "scale_slider", "budget_slider"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { min: 0, max: 100, step: 1, show_value_badge: true },
    defaultDesign: { inherit_theme: true, width: "full", thumb_shape: "circle", track_thickness: 6 },
    universal: CHOICE_UNIVERSAL,
    specificProperties: [
      c("min", "Minimum", "number"),
      c("max", "Maximum", "number"),
      c("step", "Step", "number", { min: 1 }),
      c("show_value_badge", "Show Live Value Badge", "toggle"),
    ],
    specificDesign: [
      d("active_track_color", "Active Track Color", "color"),
      d("track_thickness", "Track Thickness (px)", "slider", { min: 3, max: 14, step: 1, unit: "px" }),
    ],
  },
  {
    type: "rating",
    label: "Numeric Rating",
    category: "scale",
    group: "Ratings & Surveys",
    icon: "Award",
    description: "Numbered rating buttons with customizable range and endpoint labels.",
    aliases: ["score", "rate", "scale_number"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { min: 1, max: 5, step: 1 },
    defaultDesign: { inherit_theme: true, width: "full", button_shape: "rounded", button_size: "md" },
    universal: CHOICE_UNIVERSAL,
    specificProperties: [
      c("min", "Min Rating", "number", { min: 0, max: 10 }),
      c("max", "Max Rating", "number", { min: 2, max: 10 }),
      c("low_label", "Low Anchor Label", "text", { placeholder: "Poor" }),
      c("high_label", "High Anchor Label", "text", { placeholder: "Excellent" }),
    ],
    specificDesign: [
      d("button_shape", "Button Shape", "segmented", {
        options: [
          { value: "rounded", label: "Rounded" },
          { value: "circle", label: "Circle" },
          { value: "square", label: "Square" },
        ],
      }),
      d("selected_color", "Selected Color", "color"),
    ],
  },
  {
    type: "star_rating",
    label: "Star Rating",
    category: "scale",
    group: "Ratings & Surveys",
    icon: "Star",
    description: "Visual star/heart/thumb rating with half-star and clearable support.",
    aliases: ["stars", "review", "feedback"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { max: 5, min: 1, allow_half: false, allow_clear: true },
    defaultDesign: { inherit_theme: true, width: "full", star_size: 28, filled_color: "#f59e0b", empty_color: "#cbd5e1", rating_icon: "star" },
    universal: CHOICE_UNIVERSAL,
    specificProperties: [
      c("max", "Number of Stars", "slider", { min: 3, max: 10, step: 1 }),
      c("allow_clear", "Allow Clear Selection", "toggle"),
    ],
    specificDesign: [
      d("star_size", "Icon Size (px)", "slider", { min: 18, max: 48, step: 2, unit: "px" }),
      d("filled_color", "Filled Color", "color"),
      d("empty_color", "Empty Color", "color"),
      d("star_spacing", "Icon Spacing (px)", "slider", { min: 2, max: 18, step: 2, unit: "px" }),
    ],
  },
  {
    type: "emoji_rating",
    label: "Emoji Rating",
    category: "scale",
    group: "Ratings & Surveys",
    icon: "Smile",
    description: "Sentiment selector with customizable emojis, values, and labels.",
    aliases: ["sentiment", "mood", "csat", "reaction"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { show_labels: true },
    defaultDesign: { inherit_theme: true, width: "full", emoji_size: 28, hover_animation: true, label_placement: "below" },
    universal: CHOICE_UNIVERSAL,
    specificProperties: [
      c("show_labels", "Show Sentiment Labels", "toggle"),
    ],
    specificDesign: [
      d("emoji_size", "Emoji Size (px)", "slider", { min: 20, max: 48, step: 2, unit: "px" }),
      d("selected_bg_color", "Selected Background", "color"),
      d("hover_animation", "Hover Scale Animation", "toggle"),
    ],
  },
  {
    type: "nps",
    label: "Net Promoter Score (NPS)",
    category: "scale",
    group: "Ratings & Surveys",
    icon: "TrendingUp",
    description: "Standard 0–10 Net Promoter Score with detractor/passive/promoter bands.",
    aliases: ["promoter", "loyalty", "recommend"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { min: 0, max: 10, low_label: "Not at all likely", high_label: "Extremely likely", show_classification: true },
    defaultDesign: { inherit_theme: true, width: "full", button_shape: "rounded", use_color_gradient: true },
    universal: CHOICE_UNIVERSAL,
    specificProperties: [
      c("low_label", "Low Score Label (0)", "text"),
      c("high_label", "High Score Label (10)", "text"),
      c("show_classification", "Show Promoter/Passive/Detractor Tag", "toggle"),
    ],
    specificDesign: [
      d("use_color_gradient", "Color-Coded Score Gradient", "toggle"),
      d("button_shape", "Button Shape", "segmented", {
        options: [
          { value: "rounded", label: "Rounded" },
          { value: "circle", label: "Circle" },
        ],
      }),
    ],
  },
  {
    type: "opinion_scale",
    label: "Opinion Scale",
    category: "scale",
    group: "Ratings & Surveys",
    icon: "Gauge",
    description: "Customizable numbered agreement or satisfaction scale with anchor labels.",
    aliases: ["agreement", "semantic_scale"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { min: 1, max: 7, start_label: "Strongly Disagree", middle_label: "Neutral", end_label: "Strongly Agree" },
    defaultDesign: { inherit_theme: true, width: "full", orientation: "horizontal", button_spacing: 6 },
    universal: CHOICE_UNIVERSAL,
    specificProperties: [
      c("min", "Start Value", "number", { min: 0, max: 1 }),
      c("max", "End Value", "number", { min: 3, max: 10 }),
      c("start_label", "Start Label", "text"),
      c("middle_label", "Middle Label", "text"),
      c("end_label", "End Label", "text"),
    ],
    specificDesign: [
      d("selected_color", "Selected Color", "color"),
    ],
  },
  {
    type: "likert",
    label: "Likert Scale",
    category: "scale",
    group: "Ratings & Surveys",
    icon: "ListChecks",
    description: "Multi-statement survey scale with table or card layout.",
    aliases: ["survey_scale", "statements", "psychometric"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { options: ["Strongly Disagree", "Disagree", "Neutral", "Agree", "Strongly Agree"], require_all_statements: false },
    defaultDesign: { inherit_theme: true, width: "full", likert_layout: "table", striped_rows: true },
    universal: CHOICE_UNIVERSAL,
    specificProperties: [
      c("options", "Scale Options", "options"),
      c("require_all_statements", "Require Answer per Statement", "toggle"),
    ],
    specificDesign: [
      d("selected_color", "Selected Color", "color"),
      d("striped_rows", "Alternating Row Shading", "toggle"),
    ],
  },
  {
    type: "matrix",
    label: "Matrix Grid",
    category: "scale",
    group: "Ratings & Surveys",
    icon: "Grid3X3",
    description: "Row-by-column evaluation grid supporting single or multi-select per row.",
    aliases: ["grid", "table_choice", "rubric"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { rows: ["Ease of Use", "Performance", "Support"], columns: ["Poor", "Fair", "Good", "Excellent"], selection_mode: "single" },
    defaultDesign: { inherit_theme: true, width: "full", row_hover: true },
    universal: CHOICE_UNIVERSAL,
    specificProperties: [
      c("rows", "Matrix Rows", "options"),
      c("columns", "Matrix Columns", "options"),
      c("selection_mode", "Selection per Row", "segmented", {
        options: [
          { value: "single", label: "Single (Radio)" },
          { value: "multiple", label: "Multiple (Check)" },
        ],
      }),
    ],
    specificDesign: [
      d("header_bg_color", "Header Background", "color"),
      d("row_hover", "Highlight Row on Hover", "toggle"),
    ],
  },
  {
    type: "ranking",
    label: "Ranking Order",
    category: "scale",
    group: "Ratings & Surveys",
    icon: "ArrowUpDown",
    description: "Priority ordering list with move controls, rank badges, and limits.",
    aliases: ["order", "priority", "sort", "preferences"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { options: ["Priority 1", "Priority 2", "Priority 3"], require_complete: false },
    defaultDesign: { inherit_theme: true, width: "full", show_rank_badges: true },
    universal: CHOICE_UNIVERSAL,
    specificProperties: [
      c("options", "Ranking Items", "options"),
      c("require_complete", "Require Complete Ranking", "toggle"),
    ],
    specificDesign: [
      d("show_rank_badges", "Show Rank Number Badges", "toggle"),
      d("selected_color", "Badge Accent Color", "color"),
    ],
  },

  /* ===================== CATEGORY G — File Uploads, Media & Signature (8) ===================== */
  {
    type: "file_upload",
    label: "File Upload",
    category: "media",
    group: "Files, Media & Signature",
    icon: "Upload",
    description: "Secure private file uploader with drag-and-drop, MIME & size limits.",
    aliases: ["upload", "attachment", "file"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { max_size_mb: 10, multiple: false },
    defaultDesign: { inherit_theme: true, width: "full", dropzone_border_style: "dashed", dropzone_height: "md" },
    universal: UPLOAD_UNIVERSAL,
    specificProperties: [
      c("allowed_types", "Allowed Extensions / MIME", "text", { placeholder: ".pdf,.png,.jpg,.docx" }),
      c("max_size_mb", "Max File Size (MB)", "slider", { min: 1, max: 25, step: 1, unit: "MB" }),
      c("multiple", "Allow Multiple Files", "toggle"),
    ],
    specificDesign: [
      d("dropzone_border_style", "Drop Zone Border", "segmented", {
        options: [
          { value: "dashed", label: "Dashed" },
          { value: "solid", label: "Solid" },
        ],
      }),
      d("dropzone_height", "Drop Zone Size", "segmented", {
        options: [
          { value: "sm", label: "Compact" },
          { value: "md", label: "Standard" },
          { value: "lg", label: "Spacious" },
        ],
      }),
    ],
  },
  {
    type: "multi_file_upload",
    label: "Multi-File Upload",
    category: "media",
    group: "Files, Media & Signature",
    icon: "Files",
    description: "Multi-attachment uploader with file count bounds and combined limits.",
    aliases: ["bulk_upload", "attachments", "multiple_files"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { min_files: 0, max_files: 5, max_size_mb: 10, combined_max_mb: 25, multiple: true },
    defaultDesign: { inherit_theme: true, width: "full", upload_layout: "list", dropzone_border_style: "dashed" },
    universal: UPLOAD_UNIVERSAL,
    specificProperties: [
      c("min_files", "Min File Count", "number", { min: 0, max: 20 }),
      c("max_files", "Max File Count", "number", { min: 1, max: 20 }),
      c("max_size_mb", "Max Size per File (MB)", "slider", { min: 1, max: 25, step: 1, unit: "MB" }),
      c("allowed_types", "Allowed Formats", "text", { placeholder: ".pdf,.png,.jpg,.xlsx" }),
    ],
    specificDesign: [
      d("upload_layout", "File List Layout", "segmented", {
        options: [
          { value: "list", label: "List" },
          { value: "grid", label: "Grid" },
        ],
      }),
      d("dropzone_border_style", "Drop Zone Border", "segmented", {
        options: [
          { value: "dashed", label: "Dashed" },
          { value: "solid", label: "Solid" },
        ],
      }),
    ],
  },
  {
    type: "image_upload",
    label: "Image Upload",
    category: "media",
    group: "Files, Media & Signature",
    icon: "ImagePlus",
    description: "Image uploader with format restrictions, dimensions, and preview grid.",
    aliases: ["photo", "picture", "avatar", "screenshot"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { allowed_types: ".png,.jpg,.jpeg,.webp", max_size_mb: 5, max_files: 1 },
    defaultDesign: { inherit_theme: true, width: "full", preview_layout: "grid", dropzone_border_style: "dashed" },
    universal: UPLOAD_UNIVERSAL,
    specificProperties: [
      c("allowed_types", "Accepted Image Formats", "text", { placeholder: ".png,.jpg,.jpeg,.webp" }),
      c("max_size_mb", "Max Image Size (MB)", "slider", { min: 1, max: 25, step: 1, unit: "MB" }),
      c("multiple", "Allow Multiple Images", "toggle"),
    ],
    specificDesign: [
      d("dropzone_border_style", "Border Style", "segmented", {
        options: [
          { value: "dashed", label: "Dashed" },
          { value: "solid", label: "Solid" },
        ],
      }),
    ],
  },
  {
    type: "audio_recording",
    label: "Audio Recording",
    category: "media",
    group: "Files, Media & Signature",
    icon: "Mic",
    description: "Real browser MediaRecorder voice capture with playback and upload fallback.",
    aliases: ["voice_note", "microphone", "sound", "dictation"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { max_duration_seconds: 120, capture_mode: "record_or_upload", allow_rerecord: true, max_size_mb: 10 },
    defaultDesign: { inherit_theme: true, width: "full", show_waveform: true, show_timer: true },
    universal: UPLOAD_UNIVERSAL,
    specificProperties: [
      c("max_duration_seconds", "Max Recording Duration (s)", "slider", { min: 15, max: 300, step: 15, unit: "s" }),
      c("capture_mode", "Capture Mode", "segmented", {
        options: [
          { value: "record_or_upload", label: "Record + Upload" },
          { value: "record_only", label: "Record Only" },
        ],
      }),
      c("max_size_mb", "Max File Size (MB)", "number", { min: 1, max: 25 }),
    ],
    specificDesign: [
      d("show_waveform", "Show Live Waveform", "toggle"),
      d("show_timer", "Show Recording Timer", "toggle"),
    ],
  },
  {
    type: "video_upload",
    label: "Video Upload",
    category: "media",
    group: "Files, Media & Signature",
    icon: "Video",
    description: "Video clip uploader with format, size, and inline playback preview.",
    aliases: ["clip", "recording", "mp4", "movie"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { allowed_types: ".mp4,.webm,.mov", max_size_mb: 10, max_duration_seconds: 180 },
    defaultDesign: { inherit_theme: true, width: "full", show_video_preview: true, dropzone_border_style: "dashed" },
    universal: UPLOAD_UNIVERSAL,
    specificProperties: [
      c("allowed_types", "Allowed Video Formats", "text", { placeholder: ".mp4,.webm,.mov" }),
      c("max_size_mb", "Max Video Size (MB)", "slider", { min: 1, max: 25, step: 1, unit: "MB" }),
    ],
    specificDesign: [
      d("show_video_preview", "Inline Video Preview", "toggle"),
      d("dropzone_border_style", "Border Style", "segmented", {
        options: [
          { value: "dashed", label: "Dashed" },
          { value: "solid", label: "Solid" },
        ],
      }),
    ],
  },
  {
    type: "document_upload",
    label: "Document Upload",
    category: "media",
    group: "Files, Media & Signature",
    icon: "FileText",
    description: "PDF and Office document uploader with type labels and metadata cards.",
    aliases: ["pdf", "resume", "cv", "kyc", "contract", "invoice"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { allowed_types: ".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt", max_size_mb: 10, max_files: 1, document_type_label: "Supporting Document" },
    defaultDesign: { inherit_theme: true, width: "full", show_document_icons: true, dropzone_border_style: "dashed" },
    universal: UPLOAD_UNIVERSAL,
    specificProperties: [
      c("document_type_label", "Document Type Label", "text", { placeholder: "e.g. Resume PDF, KYC Document" }),
      c("allowed_types", "Allowed Document Formats", "text", { placeholder: ".pdf,.docx,.xlsx" }),
      c("max_size_mb", "Max Size (MB)", "slider", { min: 1, max: 25, step: 1, unit: "MB" }),
      c("multiple", "Allow Multiple Documents", "toggle"),
    ],
    specificDesign: [
      d("dropzone_border_style", "Border Style", "segmented", {
        options: [
          { value: "dashed", label: "Dashed" },
          { value: "solid", label: "Solid" },
        ],
      }),
    ],
  },
  {
    type: "drawing",
    label: "Drawing Pad",
    category: "media",
    group: "Files, Media & Signature",
    icon: "Paintbrush",
    description: "Interactive HTML5 canvas sketching pad with pen colors, undo, and clear.",
    aliases: ["sketch", "canvas", "annotate", "whiteboard"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { canvas_height: 200, pen_size: 3, allow_eraser: true },
    defaultDesign: { inherit_theme: true, width: "full", canvas_bg_color: "#ffffff", canvas_grid: false, show_toolbar: true },
    universal: UPLOAD_UNIVERSAL,
    specificProperties: [
      c("pen_size", "Pen Size (px)", "slider", { min: 1, max: 12, step: 1, unit: "px" }),
      c("allow_eraser", "Enable Clear / Eraser", "toggle"),
    ],
    specificDesign: [
      d("canvas_height", "Canvas Height (px)", "slider", { min: 120, max: 380, step: 20, unit: "px" }),
      d("canvas_bg_color", "Canvas Background", "color"),
      d("canvas_grid", "Show Sketch Grid", "toggle"),
    ],
  },
  {
    type: "signature",
    label: "Electronic Signature",
    category: "media",
    group: "Files, Media & Signature",
    icon: "PenTool",
    description: "Drawn or typed electronic signature with timestamp and acknowledgment.",
    aliases: ["sign", "esign", "autograph", "approval"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { signature_mode: "both", require_signer_name: false, acknowledgment_text: "I confirm this electronic signature represents my intent.", record_timestamp: true },
    defaultDesign: { inherit_theme: true, width: "full", canvas_height: 140, pen_thickness: 2.2, ink_color: "#0f172a", show_baseline: true, canvas_bg_color: "#ffffff" },
    universal: UPLOAD_UNIVERSAL,
    specificProperties: [
      c("signature_mode", "Signing Mode", "segmented", {
        options: [
          { value: "both", label: "Draw + Type" },
          { value: "draw", label: "Draw Only" },
          { value: "type", label: "Type Only" },
        ],
      }),
      c("require_signer_name", "Require Signer Full Name", "toggle"),
      c("acknowledgment_text", "Signing Acknowledgment", "textarea"),
      c("record_timestamp", "Record Signing Timestamp", "toggle"),
    ],
    specificDesign: [
      d("canvas_height", "Canvas Height (px)", "slider", { min: 100, max: 260, step: 20, unit: "px" }),
      d("ink_color", "Ink Color", "color"),
      d("canvas_bg_color", "Canvas Background", "color"),
      d("show_baseline", "Show Signature Baseline", "toggle"),
    ],
  },

  /* ===================== CATEGORY H — Consent, Validation & System (6) ===================== */
  {
    type: "consent_checkbox",
    label: "Consent Checkbox",
    category: "compliance",
    group: "Consent & System",
    icon: "ShieldCheck",
    description: "Explicit opt-in consent checkbox with policy version and purpose.",
    aliases: ["gdpr", "dpdp", "opt_in", "privacy", "agreement"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { consent_statement: "I explicitly consent to the collection and processing of my response.", policy_version: "1.0", consent_purpose: "Form submission processing" },
    defaultDesign: { inherit_theme: true, width: "full", checkbox_size: "md" },
    universal: { ...CHOICE_UNIVERSAL, defaultValue: false },
    specificProperties: [
      c("consent_statement", "Consent Statement", "textarea"),
      c("policy_version", "Policy Version", "text", { placeholder: "1.0" }),
      c("policy_url", "Privacy Policy URL", "text", { placeholder: "https://example.com/privacy" }),
      c("consent_purpose", "Consent Purpose", "text"),
    ],
    specificDesign: [
      d("checked_color", "Checked Color", "color"),
    ],
  },
  {
    type: "terms_acceptance",
    label: "Terms Acceptance",
    category: "compliance",
    group: "Consent & System",
    icon: "ScrollText",
    description: "Scrollable terms & conditions preview with versioned acceptance.",
    aliases: ["tos", "terms", "legal", "waiver", "nda"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { terms_version: "1.0", show_scrollable_preview: true, record_timestamp: true, terms_content: "By submitting this form, you agree to our Terms of Service and Privacy Policy." },
    defaultDesign: { inherit_theme: true, width: "full", terms_container_height: 120 },
    universal: { ...CHOICE_UNIVERSAL, defaultValue: false },
    specificProperties: [
      c("terms_content", "Terms Text", "textarea"),
      c("terms_url", "Terms Document URL", "text", { placeholder: "https://example.com/terms" }),
      c("terms_version", "Terms Version", "text", { placeholder: "1.0" }),
      c("show_scrollable_preview", "Show Scrollable Terms Box", "toggle"),
    ],
    specificDesign: [
      d("terms_container_height", "Terms Box Height (px)", "slider", { min: 80, max: 300, step: 20, unit: "px" }),
    ],
  },
  {
    type: "anti_spam",
    label: "Anti-Spam Verification",
    category: "compliance",
    group: "Consent & System",
    icon: "ShieldAlert",
    description: "Server-verified anti-spam challenge with honeypot and rate-limit hooks.",
    aliases: ["captcha", "bot_protection", "human_check", "honeypot"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { verification_method: "challenge_and_honeypot", enable_honeypot: true, failure_message: "Please complete the human verification check." },
    defaultDesign: { inherit_theme: true, width: "full", challenge_style: "card" },
    universal: CHOICE_UNIVERSAL,
    specificProperties: [
      c("verification_method", "Verification Method", "select", {
        options: [
          { value: "challenge_and_honeypot", label: "Math Challenge + Honeypot" },
          { value: "honeypot_only", label: "Invisible Honeypot + Rate Limit" },
        ],
      }),
      c("enable_honeypot", "Enable Hidden Honeypot Trap", "toggle"),
      c("failure_message", "Verification Failure Message", "text"),
    ],
    specificDesign: [
      d("challenge_style", "Container Style", "segmented", {
        options: [
          { value: "card", label: "Card" },
          { value: "minimal", label: "Minimal" },
        ],
      }),
    ],
  },
  {
    type: "custom_validation",
    label: "Custom Validation Field",
    category: "compliance",
    group: "Consent & System",
    icon: "CheckCircle2",
    description: "Input validated against a safe regex or AST expression with live test UI.",
    aliases: ["rule_input", "regex_field", "validated_text"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { pattern: "", validation_expression: "", validation_message: "Value does not satisfy custom validation rule." },
    defaultDesign: { inherit_theme: true, width: "full", show_validation_badge: true },
    universal: INPUT_UNIVERSAL,
    specificProperties: [
      c("pattern", "Safe Regex Pattern", "text", { placeholder: "^[A-Z]{2}[0-9]{4}$" }),
      c("validation_expression", "Safe Validation Expression", "formula", { placeholder: "len_ok" }),
      c("validation_message", "Custom Error Message", "text"),
    ],
    specificDesign: [
      d("show_validation_badge", "Show Live Validation Pill", "toggle"),
      d("success_border_color", "Success Border Color", "color"),
      d("error_border_color", "Error Border Color", "color"),
    ],
  },
  {
    type: "hidden",
    label: "Hidden Field",
    category: "advanced",
    group: "Consent & System",
    icon: "EyeOff",
    description: "Editor-only hidden field populated via default value or URL parameter.",
    aliases: ["utm", "tracking", "param", "invisible"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { data_type: "string", include_in_export: true },
    defaultDesign: { inherit_theme: true, width: "full", show_editor_badge: true },
    universal: {
      general: true,
      placeholder: false,
      defaultValue: true,
      validation: false,
      advanced: true,
      layout: false,
      typography: false,
      appearance: false,
      responsive: false,
    },
    specificProperties: [
      c("url_param", "URL Parameter Name", "text", { placeholder: "utm_source" }),
      c("data_type", "Data Type", "select", {
        options: [
          { value: "string", label: "Text" },
          { value: "number", label: "Number" },
          { value: "boolean", label: "Boolean" },
        ],
      }),
      c("include_in_export", "Include in CSV/XLSX Export", "toggle"),
    ],
    specificDesign: [
      d("show_editor_badge", "Show Editor-Only Badge", "toggle"),
    ],
  },
  {
    type: "unique_id",
    label: "Unique Identifier",
    category: "advanced",
    group: "Consent & System",
    icon: "Fingerprint",
    description: "Backend-generated unique reference ID with custom prefix and length.",
    aliases: ["ticket_id", "reference_number", "serial", "uuid"],
    hasInput: false,
    schemaVersion: "2.0",
    defaultConfig: { prefix: "ANV", id_length: 8, generation_mode: "random", uniqueness_scope: "form" },
    defaultDesign: { inherit_theme: true, width: "half", show_copy_button: true, editor_only: false },
    universal: { ...CONTENT_UNIVERSAL, general: true },
    specificProperties: [
      c("prefix", "Identifier Prefix", "text", { placeholder: "ANV" }),
      c("id_length", "Random Hex Length", "slider", { min: 4, max: 16, step: 2 }),
      c("uniqueness_scope", "Uniqueness Scope", "segmented", {
        options: [
          { value: "form", label: "Per Form" },
          { value: "workspace", label: "Workspace" },
        ],
      }),
    ],
    specificDesign: [
      d("show_copy_button", "Show Copy Button", "toggle"),
      d("editor_only", "Hide on Public Form", "toggle"),
    ],
  },

  /* ===================== CATEGORY I — Dynamic, Relational & Payment (4) ===================== */
  {
    type: "repeating_group",
    label: "Repeating Field Group",
    category: "advanced",
    group: "Dynamic & Payments",
    icon: "Repeat",
    description: "Repeatable multi-item entry group with min/max count and numbering.",
    aliases: ["repeater", "line_items", "subform", "rows"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { min_items: 1, max_items: 10, default_items: 1, allow_add: true, allow_remove: true },
    defaultDesign: { inherit_theme: true, width: "full", show_item_numbers: true, group_card_style: "bordered" },
    universal: CHOICE_UNIVERSAL,
    specificProperties: [
      c("min_items", "Min Repetitions", "number", { min: 0, max: 20 }),
      c("max_items", "Max Repetitions", "number", { min: 1, max: 50 }),
      c("allow_add", "Allow Adding Rows", "toggle"),
      c("allow_remove", "Allow Removing Rows", "toggle"),
      c("item_label_placeholder", "Primary Column Placeholder", "text", { placeholder: "Item name" }),
      c("item_detail_placeholder", "Secondary Column Placeholder", "text", { placeholder: "Details / quantity" }),
    ],
    specificDesign: [
      d("show_item_numbers", "Show Group Numbering", "toggle"),
      d("group_card_style", "Card Style", "segmented", {
        options: [
          { value: "bordered", label: "Bordered" },
          { value: "tinted", label: "Tinted" },
        ],
      }),
    ],
  },
  {
    type: "dynamic_collection",
    label: "Dynamic Collection",
    category: "advanced",
    group: "Dynamic & Payments",
    icon: "Layers",
    description: "Structured list or grid collection with reordering and dataset mapping.",
    aliases: ["collection", "list_items", "entries"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { min_items: 0, max_items: 20, allow_reorder: true, empty_state_text: "No items added yet" },
    defaultDesign: { inherit_theme: true, width: "full", collection_layout: "list", show_drag_handles: true },
    universal: CHOICE_UNIVERSAL,
    specificProperties: [
      c("dataset_table_id", "Authorized Dataset Source", "dataset"),
      c("min_items", "Min Items", "number", { min: 0 }),
      c("max_items", "Max Items", "number", { min: 1, max: 50 }),
      c("allow_reorder", "Allow Reordering", "toggle"),
      c("empty_state_text", "Empty State Label", "text"),
    ],
    specificDesign: [
      d("collection_layout", "Collection Layout", "segmented", {
        options: [
          { value: "list", label: "List" },
          { value: "grid", label: "Grid" },
        ],
      }),
    ],
  },
  {
    type: "relational_record",
    label: "Relational Record Selector",
    category: "advanced",
    group: "Dynamic & Payments",
    icon: "Link",
    description: "Links form responses to records in an authorized Data Studio table.",
    aliases: ["foreign_key", "relation", "lookup_record", "crm"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { selection_mode: "single", options: ["Record #101 — Acme Corp", "Record #102 — Horizon Labs"] },
    defaultDesign: { inherit_theme: true, width: "full", record_card_style: "select", show_record_meta: true },
    universal: INPUT_UNIVERSAL,
    specificProperties: [
      c("dataset_table_id", "Data Studio Table", "dataset"),
      c("display_column", "Display Column", "text", { placeholder: "company_name" }),
      c("value_column", "Value Column", "text", { placeholder: "id" }),
      c("selection_mode", "Selection Mode", "segmented", {
        options: [
          { value: "single", label: "Single" },
          { value: "multiple", label: "Multiple" },
        ],
      }),
      c("options", "Fallback Sample Records", "options"),
    ],
    specificDesign: [
      d("show_record_meta", "Show Record Metadata Badge", "toggle"),
    ],
  },
  {
    type: "payment_checkout",
    label: "Payment Checkout Field",
    category: "advanced",
    group: "Dynamic & Payments",
    icon: "CreditCard",
    description: "SampattuPay sandbox checkout summary with fixed or calculated amount.",
    aliases: ["pay", "checkout", "sampattupay", "upi", "billing"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { gateway: "sampattupay_sandbox", amount_mode: "fixed", fixed_amount: 499, currency: "INR", payment_description: "Order Payment (Sandbox)", require_payment: false, expiration_minutes: 30 },
    defaultDesign: { inherit_theme: true, width: "full", summary_card_style: "card", checkout_button_label: "Proceed to Sandbox Checkout" },
    universal: CHOICE_UNIVERSAL,
    specificProperties: [
      c("amount_mode", "Amount Mode", "segmented", {
        options: [
          { value: "fixed", label: "Fixed Amount" },
          { value: "calculated", label: "Calculated" },
        ],
      }),
      c("fixed_amount", "Fixed Amount", "number", { min: 1 }),
      c("amount_formula", "Calculated Formula", "formula", { placeholder: "quantity * 499" }),
      c("currency", "Currency", "select", {
        options: [
          { value: "INR", label: "INR (₹)" },
          { value: "USD", label: "USD ($)" },
        ],
      }),
      c("payment_description", "Payment Description", "text"),
      c("expiration_minutes", "Session Expiry (min)", "number", { min: 5, max: 120 }),
    ],
    specificDesign: [
      d("checkout_button_label", "Checkout Button Text", "text", { placeholder: "Proceed to Sandbox Checkout" }),
      d("checkout_button_color", "Checkout Button Color", "color"),
    ],
  },

  /* ===================== CATEGORY J — Quiz & Assessment (2) ===================== */
  {
    type: "quiz_question",
    label: "Quiz Question",
    category: "assessment",
    group: "Quiz & Assessment",
    icon: "HelpCircle",
    description: "Graded multiple-choice question with private answer key and points.",
    aliases: ["exam", "test", "trivia", "mcq"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { question_type: "single_choice", options: ["A", "B", "C"], correct_answer: "A", points: 5, answer_reveal_policy: "after_submit" },
    defaultDesign: { inherit_theme: true, width: "full", show_points_badge: true, correct_color: "#059669", incorrect_color: "#dc2626" },
    universal: CHOICE_UNIVERSAL,
    specificProperties: [
      c("options", "Answer Options", "options"),
      c("correct_answer", "Correct Answer (Private)", "text", { tooltip: "Stripped from public respondent payloads automatically." }),
      c("points", "Points", "number", { min: 0, max: 100 }),
      c("explanation", "Answer Explanation", "textarea"),
      c("answer_reveal_policy", "Reveal Policy", "select", {
        options: [
          { value: "after_submit", label: "After Submit" },
          { value: "never", label: "Never Reveal" },
        ],
      }),
    ],
    specificDesign: [
      d("show_points_badge", "Show Points Badge", "toggle"),
      d("correct_color", "Correct Accent Color", "color"),
    ],
  },
  {
    type: "scored_question",
    label: "Scored Question",
    category: "assessment",
    group: "Quiz & Assessment",
    icon: "Target",
    description: "Weighted assessment question supporting partial and negative scoring.",
    aliases: ["weighted", "rubric", "assessment", "points"],
    hasInput: true,
    schemaVersion: "2.0",
    defaultConfig: { options: ["Low", "Medium", "High"], option_weights: { Low: 1, Medium: 3, High: 5 }, points: 5, partial_scoring: true, negative_scoring: false },
    defaultDesign: { inherit_theme: true, width: "full", show_score_badge: true },
    universal: CHOICE_UNIVERSAL,
    specificProperties: [
      c("options", "Options", "options"),
      c("points", "Max Points", "number", { min: 0, max: 100 }),
      c("partial_scoring", "Enable Partial Scoring", "toggle"),
      c("negative_scoring", "Enable Negative Scoring", "toggle"),
    ],
    specificDesign: [
      d("show_score_badge", "Show Score Badge", "toggle"),
      d("selected_color", "Selected Accent", "color"),
    ],
  },

  /* ===================== CATEGORY K — Layout & Content Blocks (9) ===================== */
  {
    type: "section",
    label: "Section Container",
    category: "layout",
    group: "Layout & Content",
    icon: "LayoutTemplate",
    description: "Visual section divider with heading, description, and collapsible option.",
    aliases: ["group", "step", "panel", "fieldset"],
    hasInput: false,
    schemaVersion: "2.0",
    defaultConfig: { collapsible: false, default_collapsed: false, multi_step_break: false },
    defaultDesign: { inherit_theme: true, width: "full", padding: 16, section_columns: 1 },
    universal: { ...CONTENT_UNIVERSAL, general: true },
    specificProperties: [
      c("collapsible", "Collapsible Section", "toggle"),
      c("multi_step_break", "Multi-Step Page Break", "toggle"),
    ],
    specificDesign: [
      d("container_bg", "Section Background", "color"),
      d("heading_color", "Section Heading Color", "color"),
      d("padding", "Section Padding (px)", "slider", { min: 0, max: 40, step: 4, unit: "px" }),
    ],
  },
  {
    type: "heading",
    label: "Heading",
    category: "content",
    group: "Layout & Content",
    icon: "Heading",
    description: "Display heading block with configurable semantic level (H1–H4).",
    aliases: ["title", "header", "h1", "h2", "banner"],
    hasInput: false,
    schemaVersion: "2.0",
    defaultConfig: { heading_level: "h2" },
    defaultDesign: { inherit_theme: true, width: "full", font_size: 20, font_weight: "600", text_align: "left" },
    universal: CONTENT_UNIVERSAL,
    specificProperties: [
      c("label", "Heading Text", "text"),
      c("heading_level", "Heading Level", "segmented", {
        options: [
          { value: "h1", label: "H1" },
          { value: "h2", label: "H2" },
          { value: "h3", label: "H3" },
          { value: "h4", label: "H4" },
        ],
      }),
    ],
    specificDesign: [
      d("text_color", "Heading Color", "color"),
      d("text_align", "Alignment", "segmented", {
        options: [
          { value: "left", label: "Left" },
          { value: "center", label: "Center" },
          { value: "right", label: "Right" },
        ],
      }),
    ],
  },
  {
    type: "paragraph",
    label: "Paragraph",
    category: "content",
    group: "Layout & Content",
    icon: "AlignJustify",
    description: "Formatted instructional text block with safe link support.",
    aliases: ["text_block", "instructions", "copy", "description"],
    hasInput: false,
    schemaVersion: "2.0",
    defaultConfig: { content: "Provide helpful instructions or context for your respondents here." },
    defaultDesign: { inherit_theme: true, width: "full", font_size: 14, line_height: 1.6, text_align: "left" },
    universal: CONTENT_UNIVERSAL,
    specificProperties: [
      c("content", "Paragraph Text", "textarea"),
    ],
    specificDesign: [
      d("text_color", "Text Color", "color"),
      d("text_align", "Alignment", "segmented", {
        options: [
          { value: "left", label: "Left" },
          { value: "center", label: "Center" },
          { value: "right", label: "Right" },
        ],
      }),
    ],
  },
  {
    type: "divider",
    label: "Divider",
    category: "content",
    group: "Layout & Content",
    icon: "Minus",
    description: "Horizontal separator line with style, thickness, color, and optional label.",
    aliases: ["separator", "hr", "line", "spacer"],
    hasInput: false,
    schemaVersion: "2.0",
    defaultConfig: { divider_label: "", divider_orientation: "horizontal" },
    defaultDesign: { inherit_theme: true, width: "full", line_thickness: 1, line_style: "solid", divider_width: 100, vertical_spacing: 12 },
    universal: { ...CONTENT_UNIVERSAL, typography: false, appearance: false },
    specificProperties: [
      c("divider_label", "Optional Center Label", "text", { placeholder: "e.g. Section Break" }),
    ],
    specificDesign: [
      d("line_style", "Line Style", "segmented", {
        options: [
          { value: "solid", label: "Solid" },
          { value: "dashed", label: "Dashed" },
          { value: "dotted", label: "Dotted" },
        ],
      }),
      d("line_thickness", "Line Thickness (px)", "slider", { min: 1, max: 8, step: 1, unit: "px" }),
      d("line_color", "Line Color", "color"),
      d("divider_width", "Width (%)", "slider", { min: 20, max: 100, step: 5, unit: "%" }),
      d("vertical_spacing", "Vertical Spacing (px)", "slider", { min: 4, max: 40, step: 4, unit: "px" }),
    ],
  },
  {
    type: "callout",
    label: "Callout Block",
    category: "content",
    group: "Layout & Content",
    icon: "Info",
    description: "Highlighted notice banner with tone presets and optional safe action link.",
    aliases: ["alert", "notice", "banner", "tip", "warning"],
    hasInput: false,
    schemaVersion: "2.0",
    defaultConfig: { callout_type: "info", description: "Important guidance for respondents." },
    defaultDesign: { inherit_theme: true, width: "full", callout_preset: "info", padding: 16 },
    universal: CONTENT_UNIVERSAL,
    specificProperties: [
      c("label", "Callout Title", "text"),
      c("description", "Callout Message", "textarea"),
      c("callout_type", "Callout Tone", "segmented", {
        options: [
          { value: "info", label: "Info" },
          { value: "success", label: "Success" },
          { value: "warning", label: "Warning" },
          { value: "neutral", label: "Neutral" },
        ],
      }),
      c("action_label", "Action Link Label", "text", { placeholder: "Learn more" }),
      c("action_url", "Action Link URL", "text", { placeholder: "https://..." }),
    ],
    specificDesign: [
      d("background_color", "Custom Background", "color"),
      d("border_color", "Custom Border", "color"),
      d("padding", "Padding (px)", "slider", { min: 8, max: 32, step: 4, unit: "px" }),
    ],
  },
  {
    type: "image_block",
    label: "Image Block",
    category: "content",
    group: "Layout & Content",
    icon: "FileImage",
    description: "Static visual media block with alt text, caption, and aspect ratio.",
    aliases: ["banner_image", "logo", "illustration", "graphic"],
    hasInput: false,
    schemaVersion: "2.0",
    defaultConfig: { url: "", alt_text: "", caption: "" },
    defaultDesign: { inherit_theme: true, width: "full", image_aspect_ratio: "16/9", object_fit: "cover", border_radius: 12, alignment: "center" },
    universal: CONTENT_UNIVERSAL,
    specificProperties: [
      c("url", "Approved Image URL", "text", { placeholder: "https://..." }),
      c("alt_text", "Alternative Text (A11y)", "text", { placeholder: "Describe the image" }),
      c("caption", "Caption", "text"),
      c("link_url", "Optional Safe Link URL", "text", { placeholder: "https://..." }),
    ],
    specificDesign: [
      d("image_aspect_ratio", "Aspect Ratio", "segmented", {
        options: [
          { value: "16/9", label: "16:9" },
          { value: "4/3", label: "4:3" },
          { value: "1/1", label: "1:1" },
          { value: "auto", label: "Auto" },
        ],
      }),
      d("object_fit", "Object Fit", "segmented", {
        options: [
          { value: "cover", label: "Cover" },
          { value: "contain", label: "Contain" },
        ],
      }),
    ],
  },
  {
    type: "video_embed",
    label: "Video Embed",
    category: "content",
    group: "Layout & Content",
    icon: "PlayCircle",
    description: "Privacy-safe video embed restricted to YouTube, Vimeo, and Loom.",
    aliases: ["youtube", "vimeo", "loom", "media_embed"],
    hasInput: false,
    schemaVersion: "2.0",
    defaultConfig: { url: "", provider: "youtube", show_controls: true, privacy_enhanced: true },
    defaultDesign: { inherit_theme: true, width: "full", video_aspect_ratio: "16/9", border_radius: 12 },
    universal: CONTENT_UNIVERSAL,
    specificProperties: [
      c("url", "Approved Video URL", "text", { placeholder: "https://www.youtube.com/watch?v=...", tooltip: "Only YouTube, Vimeo, and Loom URLs are permitted." }),
      c("show_controls", "Show Player Controls", "toggle"),
      c("privacy_enhanced", "Privacy-Enhanced Embed", "toggle"),
    ],
    specificDesign: [
      d("video_aspect_ratio", "Aspect Ratio", "segmented", {
        options: [
          { value: "16/9", label: "16:9" },
          { value: "4/3", label: "4:3" },
        ],
      }),
    ],
  },
  {
    type: "sanitized_html",
    label: "Sanitized HTML Block",
    category: "content",
    group: "Layout & Content",
    icon: "Code",
    description: "Safe HTML markup block strictly sanitized on both client and server.",
    aliases: ["html", "custom_markup", "embed_text"],
    hasInput: false,
    schemaVersion: "2.0",
    defaultConfig: { content: "<p><strong>Note:</strong> Safe formatted markup is allowed; scripts are stripped.</p>" },
    defaultDesign: { inherit_theme: true, width: "full", padding: 14, border_radius: 12 },
    universal: CONTENT_UNIVERSAL,
    specificProperties: [
      c("content", "Safe HTML Markup", "code", { placeholder: "<p>Formatted text...</p>", tooltip: "Scripts, event handlers, and unsafe URLs are stripped." }),
    ],
    specificDesign: [
      d("background_color", "Container Background", "color"),
      d("padding", "Padding (px)", "slider", { min: 0, max: 32, step: 4, unit: "px" }),
    ],
  },
  {
    type: "progress_indicator",
    label: "Progress Indicator",
    category: "content",
    group: "Layout & Content",
    icon: "BarChart2",
    description: "Live completion tracker supporting linear bar, circular, or step dots.",
    aliases: ["progress", "stepper_bar", "completion", "meter"],
    hasInput: false,
    schemaVersion: "2.0",
    defaultConfig: { progress_method: "answered", step_labels: ["Step 1", "Step 2", "Step 3"], show_percentage: true, completion_message: "All set!" },
    defaultDesign: { inherit_theme: true, width: "full", progress_style: "linear", track_thickness: 8, label_position: "top" },
    universal: CONTENT_UNIVERSAL,
    specificProperties: [
      c("label", "Progress Label", "text"),
      c("progress_method", "Calculation Method", "segmented", {
        options: [
          { value: "answered", label: "Answered Fields" },
          { value: "steps", label: "Step-Based" },
        ],
      }),
      c("step_labels", "Step Labels", "tags", { placeholder: "Details, Verification, Confirm" }),
      c("show_percentage", "Show Percentage", "toggle"),
      c("completion_message", "Completion Message", "text"),
    ],
    specificDesign: [
      d("progress_style", "Indicator Style", "segmented", {
        options: [
          { value: "linear", label: "Linear Bar" },
          { value: "steps", label: "Step Dots" },
          { value: "circular", label: "Circular" },
        ],
      }),
      d("active_color", "Active Color", "color"),
      d("inactive_color", "Track Color", "color"),
      d("track_thickness", "Track Thickness (px)", "slider", { min: 4, max: 16, step: 2, unit: "px" }),
    ],
  },
];

export const FIELD_SPEC_MAP: Record<string, FieldSpec> = Object.fromEntries(
  FIELD_SPECS.map((s) => [s.type, s])
);

export function getFieldSpec(type: string): FieldSpec {
  return FIELD_SPEC_MAP[type] || FIELD_SPECS[0];
}
