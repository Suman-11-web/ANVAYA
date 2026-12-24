"""Authoritative 72-Field Schema-Driven Properties, Design & Validation Registry for ANVAYA Studio."""
from __future__ import annotations

import re
from typing import Any
from urllib.parse import urlparse

SCHEMA_VERSION = "2.0"

ALLOWED_WIDTHS = {"full", "half", "one_third", "two_thirds", "custom"}
ALLOWED_ALIGNMENTS = {"left", "center", "right"}
ALLOWED_LABEL_POSITIONS = {"top", "left", "floating", "hidden"}
ALLOWED_BORDER_STYLES = {"solid", "dashed", "dotted", "none"}
ALLOWED_INPUT_STYLES = {"outlined", "filled", "underline"}
ALLOWED_VIDEO_HOSTS = {
    "youtube.com",
    "www.youtube.com",
    "youtu.be",
    "youtube-nocookie.com",
    "www.youtube-nocookie.com",
    "vimeo.com",
    "player.vimeo.com",
    "loom.com",
    "www.loom.com",
}

UNSAFE_CSS_PATTERNS = (
    "expression(",
    "javascript:",
    "vbscript:",
    "data:text/html",
    "@import",
    "<script",
    "</script",
    "url(",
    "{",
    "}",
    ";",
)

HEX_COLOR_RE = re.compile(r"^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$")
RGBA_COLOR_RE = re.compile(r"^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(\s*,\s*(0|1|0?\.\d+))?\s*\)$")
NAMED_SAFE_COLORS = {"transparent", "inherit", "currentcolor", "white", "black"}

UNIVERSAL_GENERAL_PROPS = [
    "label", "key", "placeholder", "description", "help_text", "default_value",
    "required", "read_only", "disabled", "hidden_state", "aria_label", "autocomplete",
]
UNIVERSAL_VALIDATION_PROPS = [
    "validation_message", "unique_value", "allowed_values", "disallowed_values",
    "conditional_required", "validation_trigger",
]
UNIVERSAL_ADVANCED_PROPS = [
    "conditional_visibility", "conditional_enable", "data_mapping", "prefill_value",
    "url_param", "export_label", "display_format", "sensitive_classification", "retention_days",
]
UNIVERSAL_DESIGN_PROPS = [
    "inherit_theme", "width", "custom_width_percent", "alignment", "label_position",
    "label_visible", "orientation", "padding", "margin", "spacing",
    "font_family", "font_size", "font_weight", "line_height", "letter_spacing",
    "text_align", "label_color", "input_text_color", "placeholder_color",
    "description_color", "error_color", "background_color", "border_color",
    "border_width", "border_style", "border_radius", "shadow", "focus_ring_color",
    "hover_border_color", "disabled_opacity", "error_border_color", "success_border_color",
    "responsive",
]


def _f(
    ftype: str,
    label: str,
    category: str,
    group: str,
    icon: str,
    description: str,
    aliases: list[str],
    has_input: bool,
    supported_properties: list[str],
    supported_design: list[str],
    default_config: dict[str, Any] | None = None,
    default_design: dict[str, Any] | None = None,
    note: str | None = None,
) -> dict[str, Any]:
    entry: dict[str, Any] = {
        "type": ftype,
        "label": label,
        "category": category,
        "group": group,
        "icon": icon,
        "description": description,
        "aliases": aliases,
        "has_input": has_input,
        "schema_version": SCHEMA_VERSION,
        "supports_responsive": ftype != "hidden",
        "default_config": default_config or {},
        "default_design": default_design or {"inherit_theme": True, "width": "full"},
        "supported_properties": supported_properties,
        "supported_design": supported_design,
    }
    if note:
        entry["note"] = note
    return entry


FIELD_TYPES: list[dict[str, Any]] = [
    # CATEGORY A — Text & Identity Fields (7)
    _f(
        "short_text", "Short Text", "text", "Text & Identity", "Type",
        "Single-line text input with pattern, counter, and transform rules.",
        ["text", "input", "name", "string"], True,
        ["min_length", "max_length", "default_value", "pattern", "show_char_counter", "text_transform", "autocomplete"],
        ["input_height", "prefix", "suffix", "leading_icon", "input_style", "counter_position"],
        {"max_length": 255, "show_char_counter": False, "text_transform": "none"},
        {"inherit_theme": True, "width": "full", "input_style": "outlined", "input_height": "md"},
    ),
    _f(
        "long_text", "Long Text", "text", "Text & Identity", "AlignLeft",
        "Multi-line textarea with auto-expand, character and word counters.",
        ["textarea", "paragraph_input", "comments", "notes"], True,
        ["min_length", "max_length", "rows", "max_rows", "auto_expand", "show_char_counter", "show_word_counter"],
        ["textarea_height", "resize_behavior", "counter_style", "padding", "line_height"],
        {"rows": 4, "max_rows": 10, "auto_expand": False, "show_char_counter": True, "show_word_counter": False},
        {"inherit_theme": True, "width": "full", "resize_behavior": "vertical"},
    ),
    _f(
        "rich_text", "Rich Text", "text", "Text & Identity", "FileEdit",
        "Sanitized formatted text editor with configurable toolbar controls.",
        ["wysiwyg", "formatted", "markdown", "editor"], True,
        ["allowed_formats", "max_length", "sanitized_paste"],
        ["toolbar_position", "toolbar_bg", "editor_height", "content_typography", "toolbar_icon_size"],
        {"allowed_formats": ["bold", "italic", "underline", "headings", "lists", "links"], "max_length": 5000, "sanitized_paste": True},
        {"inherit_theme": True, "width": "full", "toolbar_position": "top", "editor_height": 180},
    ),
    _f(
        "masked_code", "Masked Code", "text", "Text & Identity", "KeyRound",
        "Non-credential segmented or masked reference code input.",
        ["code", "reference", "pin", "voucher", "mask"], True,
        ["input_mask", "code_mode", "code_length", "separator", "auto_advance", "mask_characters", "allow_reveal"],
        ["segmented_boxes", "box_size", "box_spacing", "active_segment_color", "mask_char"],
        {"input_mask": "XXXX-XXXX", "code_mode": "alphanumeric", "code_length": 6, "separator": "-", "auto_advance": True, "mask_characters": False, "allow_reveal": True},
        {"inherit_theme": True, "width": "full", "segmented_boxes": True, "box_size": 44, "box_spacing": 8},
        note="Non-credential masked input only",
    ),
    _f(
        "email", "Email", "contact", "Text & Identity", "Mail",
        "Validated email address with domain allow/block lists and confirmation.",
        ["mail", "e-mail", "contact"], True,
        ["allowed_domains", "blocked_domains", "require_confirmation", "normalize_lowercase", "block_disposable"],
        ["show_email_icon", "domain_suffix", "confirmation_layout", "validation_indicator"],
        {"normalize_lowercase": True, "require_confirmation": False, "block_disposable": False},
        {"inherit_theme": True, "width": "full", "show_email_icon": True, "confirmation_layout": "stacked"},
    ),
    _f(
        "phone", "Phone", "contact", "Text & Identity", "Phone",
        "International or national phone input with country code and extension.",
        ["mobile", "telephone", "whatsapp", "sms"], True,
        ["default_country", "allowed_countries", "show_country_selector", "phone_format", "allow_extension"],
        ["show_flag", "country_selector_style", "phone_spacing", "country_code_layout"],
        {"default_country": "IN", "show_country_selector": True, "phone_format": "international", "allow_extension": False},
        {"inherit_theme": True, "width": "full", "show_flag": True, "country_code_layout": "combined"},
    ),
    _f(
        "url", "Website URL", "contact", "Text & Identity", "Link2",
        "Validated URL input with protocol rules and domain filtering.",
        ["website", "link", "portfolio", "homepage"], True,
        ["allowed_protocols", "auto_https", "allowed_domains", "blocked_domains", "max_length", "normalize_url"],
        ["show_link_icon", "show_protocol_prefix", "url_preview_style", "validation_indicator"],
        {"allowed_protocols": ["https", "http"], "auto_https": True, "max_length": 2048},
        {"inherit_theme": True, "width": "full", "show_link_icon": True, "show_protocol_prefix": True},
    ),

    # CATEGORY B — Numeric & Calculation Fields (7)
    _f(
        "number", "Number", "numeric", "Numeric & Calculation", "Hash",
        "Whole or signed numeric input with min/max bounds and step controls.",
        ["integer", "count", "age", "numeric"], True,
        ["min", "max", "step", "integer_only", "allow_negative", "default_value"],
        ["number_input_style", "show_steppers", "numeric_align", "unit_suffix"],
        {"step": 1, "integer_only": True, "allow_negative": True},
        {"inherit_theme": True, "width": "full", "show_steppers": True, "numeric_align": "left"},
    ),
    _f(
        "decimal", "Decimal", "numeric", "Numeric & Calculation", "Percent",
        "High-precision decimal number with rounding and locale formatting.",
        ["float", "precision", "measurement"], True,
        ["decimal_precision", "rounding_mode", "min", "max", "step", "locale_format"],
        ["decimal_separator", "numeric_align", "prefix", "suffix", "show_precision_hint"],
        {"decimal_precision": 2, "rounding_mode": "half_up", "step": 0.01, "locale_format": "en-IN"},
        {"inherit_theme": True, "width": "full", "numeric_align": "right"},
    ),
    _f(
        "currency", "Currency (INR/USD)", "numeric", "Numeric & Calculation", "IndianRupee",
        "Monetary input supporting INR, USD, EUR with regional number grouping.",
        ["money", "price", "amount", "inr", "usd", "budget"], True,
        ["currency", "decimal_precision", "min", "max", "number_format_system"],
        ["currency_symbol_position", "amount_font_size", "currency_selector_style", "numeric_align"],
        {"currency": "INR", "decimal_precision": 2, "number_format_system": "indian"},
        {"inherit_theme": True, "width": "full", "currency_symbol_position": "prefix", "numeric_align": "left"},
    ),
    _f(
        "percentage", "Percentage", "numeric", "Numeric & Calculation", "Percent",
        "Percentage input with optional slider and visual progress bar.",
        ["percent", "ratio", "discount", "rate"], True,
        ["min", "max", "decimal_precision", "step", "default_value"],
        ["percent_symbol_position", "display_mode", "show_visual_bar"],
        {"min": 0, "max": 100, "decimal_precision": 0, "step": 1},
        {"inherit_theme": True, "width": "full", "percent_symbol_position": "suffix", "display_mode": "input", "show_visual_bar": True},
    ),
    _f(
        "quantity", "Quantity Selector", "numeric", "Numeric & Calculation", "PlusCircle",
        "Interactive +/- stepper with min/max bounds and stock limit support.",
        ["stepper", "counter", "units", "items"], True,
        ["min", "max", "step", "default_value", "stock_dataset_id"],
        ["button_style", "button_size", "display_size", "orientation"],
        {"min": 1, "max": 100, "step": 1, "default_value": 1},
        {"inherit_theme": True, "width": "half", "button_style": "outlined", "button_size": "md", "orientation": "horizontal"},
    ),
    _f(
        "calculated", "Calculated Field", "logic", "Numeric & Calculation", "Calculator",
        "Read-only computed result built from safe AST field expressions.",
        ["total", "sum", "compute", "subtotal"], False,
        ["source_fields", "operation", "formula", "recalculate_on", "decimal_precision", "empty_value_handling"],
        ["result_card_style", "result_font_size", "prefix", "suffix", "result_bg_color"],
        {"formula": "quantity * 100", "operation": "custom", "decimal_precision": 2, "empty_value_handling": "zero"},
        {"inherit_theme": True, "width": "full", "result_card_style": "tinted", "result_font_size": "lg"},
    ),
    _f(
        "formula", "Formula Field", "logic", "Numeric & Calculation", "Sigma",
        "Safe AST formula editor with math functions, test values, and live preview.",
        ["expression", "math", "ast", "derived"], False,
        ["formula", "decimal_precision", "test_inputs", "show_formula_in_editor"],
        ["result_card_style", "formula_error_color", "numeric_align", "prefix", "suffix"],
        {"formula": "", "decimal_precision": 2, "show_formula_in_editor": True},
        {"inherit_theme": True, "width": "full", "result_card_style": "bordered", "numeric_align": "right"},
    ),

    # CATEGORY C — Choice & Selection Fields (8)
    _f(
        "single_choice", "Single Choice", "choice", "Choice & Selection", "CircleDot",
        "Single-select radio buttons or visual option cards with Other option.",
        ["radio", "select_one", "options"], True,
        ["options", "option_descriptions", "default_value", "randomize_options", "allow_other"],
        ["choice_style", "orientation", "selected_color", "unselected_color", "option_spacing"],
        {"options": ["Option A", "Option B"], "randomize_options": False, "allow_other": False},
        {"inherit_theme": True, "width": "full", "choice_style": "cards", "orientation": "vertical", "option_spacing": 8},
    ),
    _f(
        "multiple_choice", "Multiple Choice", "choice", "Choice & Selection", "CheckSquare",
        "Multi-select checkboxes or cards with min/max selection limits.",
        ["checkbox", "checkboxes", "multi_select"], True,
        ["options", "min_selections", "max_selections", "default_value", "allow_select_all", "allow_other"],
        ["choice_style", "columns", "selected_color", "checkbox_size", "option_spacing"],
        {"options": ["Option A", "Option B", "Option C"], "allow_select_all": False, "allow_other": False},
        {"inherit_theme": True, "width": "full", "choice_style": "cards", "columns": 1, "checkbox_size": "md"},
    ),
    _f(
        "dropdown", "Dropdown", "choice", "Choice & Selection", "ChevronDown",
        "Classic select dropdown with optional groups and clearable state.",
        ["select", "combobox", "menu"], True,
        ["options", "placeholder", "default_value", "option_groups", "clearable"],
        ["input_height", "menu_radius", "dropdown_icon", "selected_item_color", "menu_spacing"],
        {"options": ["Choice 1", "Choice 2"], "clearable": True},
        {"inherit_theme": True, "width": "full", "input_height": "md"},
    ),
    _f(
        "searchable_dropdown", "Searchable Dropdown", "choice", "Choice & Selection", "Search",
        "Filterable option selector with partial/exact matching and empty state.",
        ["autocomplete", "typeahead", "filter_select"], True,
        ["options", "min_search_length", "match_mode", "empty_message", "search_debounce_ms"],
        ["search_input_style", "highlight_matches", "max_menu_height", "empty_state_style"],
        {"options": ["Bengaluru", "Mysuru", "Mumbai", "Delhi"], "min_search_length": 0, "match_mode": "partial", "empty_message": "No matching options"},
        {"inherit_theme": True, "width": "full", "highlight_matches": True, "max_menu_height": 220},
    ),
    _f(
        "dynamic_dropdown", "Dynamic Dataset Dropdown", "choice", "Choice & Selection", "Database",
        "Options dynamically hydrated from an authorized Data Studio table.",
        ["dataset", "lookup", "table_select", "dynamic"], True,
        ["dataset_table_id", "label_column", "value_column", "filter_rule", "sort_by", "result_limit", "refresh_mode", "options"],
        ["loading_indicator", "show_record_meta", "results_layout", "empty_state_style"],
        {"options": ["Record 1", "Record 2"], "result_limit": 50, "refresh_mode": "on_load"},
        {"inherit_theme": True, "width": "full", "show_record_meta": False},
    ),
    _f(
        "dependent_dropdown", "Dependent Dropdown", "choice", "Choice & Selection", "GitBranch",
        "Cascading dropdown whose options filter dynamically from a parent field.",
        ["cascading", "chained", "conditional_select"], True,
        ["parent_field_key", "parent_child_map", "reset_on_parent_change", "default_value", "options"],
        ["show_dependency_badge", "disabled_opacity", "parent_child_layout"],
        {"options": ["Sub-option 1", "Sub-option 2"], "parent_child_map": {}, "reset_on_parent_change": True},
        {"inherit_theme": True, "width": "full", "show_dependency_badge": True},
    ),
    _f(
        "image_choice", "Image Choices", "choice", "Choice & Selection", "Image",
        "Visual image card picker supporting single or multiple selection.",
        ["picture_choice", "visual_select", "gallery_choice"], True,
        ["image_options", "options", "selection_mode", "min_selections", "max_selections"],
        ["image_aspect_ratio", "grid_columns", "image_fit", "card_radius", "selection_overlay", "caption_position"],
        {"options": ["Design A", "Design B"], "selection_mode": "single"},
        {"inherit_theme": True, "width": "full", "image_aspect_ratio": "16/9", "grid_columns": 2, "image_fit": "cover", "caption_position": "below"},
    ),
    _f(
        "product_choice", "Product Choices", "choice", "Choice & Selection", "ShoppingBag",
        "Product catalog selector with SKU, price, variants, and quantity limits.",
        ["catalog", "items", "sku", "store", "order"], True,
        ["products", "options", "currency", "allow_quantity", "max_quantity", "dataset_table_id"],
        ["card_layout", "image_aspect_ratio", "price_style", "selected_color", "quantity_control_style"],
        {"options": ["Starter Plan", "Pro Suite"], "currency": "INR", "allow_quantity": False, "max_quantity": 10},
        {"inherit_theme": True, "width": "full", "card_layout": "grid", "image_aspect_ratio": "4/3"},
    ),

    # CATEGORY D — Geographic & Address Fields (6)
    _f(
        "country", "Country", "location", "Geographic & Address", "Globe",
        "Country selector with search, flag display, and ISO or name output.",
        ["nation", "geo", "region"], True,
        ["allowed_countries", "default_country", "output_format", "searchable"],
        ["show_flag", "text_align", "selector_style"],
        {"default_country": "India", "output_format": "name", "searchable": True},
        {"inherit_theme": True, "width": "half", "show_flag": True},
    ),
    _f(
        "state", "State / Province", "location", "Geographic & Address", "Map",
        "Region selector optionally linked to a Country field with manual fallback.",
        ["province", "region", "territory"], True,
        ["linked_country_field", "allowed_regions", "default_value", "allow_manual_entry"],
        ["selector_layout", "disabled_opacity"],
        {"allow_manual_entry": True},
        {"inherit_theme": True, "width": "half"},
    ),
    _f(
        "city", "City", "location", "Geographic & Address", "Building2",
        "City selector with optional country/state dependency and manual fallback.",
        ["town", "municipality", "locality"], True,
        ["linked_country_field", "linked_state_field", "searchable", "allow_manual_entry"],
        ["show_location_icon", "results_layout"],
        {"searchable": True, "allow_manual_entry": True},
        {"inherit_theme": True, "width": "half", "show_location_icon": True},
    ),
    _f(
        "postal_code", "Postal / PIN Code", "location", "Geographic & Address", "MapPin",
        "Country-aware postal / PIN / ZIP code with format validation.",
        ["pin", "pincode", "zip", "zipcode"], True,
        ["linked_country", "min_length", "max_length", "code_mode", "pattern"],
        ["input_mask_hint", "prefix", "validation_indicator"],
        {"linked_country": "IN", "min_length": 5, "max_length": 10, "code_mode": "numeric"},
        {"inherit_theme": True, "width": "half"},
    ),
    _f(
        "address", "Full Address", "location", "Geographic & Address", "Home",
        "Structured multi-part postal address with per-component required rules.",
        ["street", "shipping", "billing_address", "residence"], True,
        ["enabled_components", "required_components", "component_order"],
        ["address_columns", "component_spacing", "show_sub_labels", "density"],
        {"enabled_components": ["line1", "line2", "city", "state", "postal", "country"], "required_components": ["line1", "city", "postal"]},
        {"inherit_theme": True, "width": "full", "address_columns": 2, "density": "comfortable", "show_sub_labels": True},
    ),
    _f(
        "location_consent", "Consent-Based Location", "location", "Geographic & Address", "Navigation",
        "Explicitly consented geolocation capture with manual coordinate fallback.",
        ["gps", "coordinates", "geolocation", "map_pin"], True,
        ["consent_text", "high_accuracy", "allow_manual_fallback", "coordinate_precision", "retention_days"],
        ["permission_button_label", "map_preview_height", "show_coordinates"],
        {"consent_text": "I consent to sharing my approximate coordinates for this submission.", "high_accuracy": False, "allow_manual_fallback": True, "coordinate_precision": 4},
        {"inherit_theme": True, "width": "full", "map_preview_height": 140, "show_coordinates": True},
    ),

    # CATEGORY E — Date, Time & Scheduling Fields (6)
    _f(
        "date", "Date", "datetime", "Date, Time & Scheduling", "Calendar",
        "Date picker with min/max bounds, past/future locks, and weekday blocks.",
        ["dob", "birthday", "day", "calendar"], True,
        ["date_format", "min_date", "max_date", "disable_past", "disable_future", "disabled_weekdays", "default_date"],
        ["show_calendar_icon", "selected_color", "input_style"],
        {"date_format": "YYYY-MM-DD", "disable_past": False, "disable_future": False, "disabled_weekdays": []},
        {"inherit_theme": True, "width": "half", "show_calendar_icon": True},
    ),
    _f(
        "time", "Time", "datetime", "Date, Time & Scheduling", "Clock",
        "Time selector with 12h/24h format, min/max bounds, and minute step.",
        ["clock", "hour", "schedule_time"], True,
        ["time_format", "min_time", "max_time", "minute_interval", "default_time", "timezone"],
        ["time_picker_style", "show_clock_icon", "selected_color"],
        {"time_format": "24h", "minute_interval": 15, "timezone": "Asia/Kolkata"},
        {"inherit_theme": True, "width": "half", "show_clock_icon": True},
    ),
    _f(
        "datetime", "Date & Time", "datetime", "Date, Time & Scheduling", "CalendarClock",
        "Combined or split date and time selector with timezone support.",
        ["timestamp", "meeting_time", "event_time"], True,
        ["min_datetime", "max_datetime", "timezone", "date_format", "minute_interval", "default_value"],
        ["datetime_layout", "show_calendar_icon"],
        {"timezone": "Asia/Kolkata", "minute_interval": 15},
        {"inherit_theme": True, "width": "full", "datetime_layout": "combined"},
    ),
    _f(
        "date_range", "Date Range", "datetime", "Date, Time & Scheduling", "CalendarRange",
        "Start and end date selector with min/max duration validation.",
        ["period", "check_in", "stay", "leave_dates"], True,
        ["min_date", "max_date", "min_duration_days", "max_duration_days", "start_label", "end_label"],
        ["range_layout", "selected_range_color", "show_duration_summary"],
        {"min_duration_days": 1, "start_label": "Start Date", "end_label": "End Date"},
        {"inherit_theme": True, "width": "full", "range_layout": "side_by_side", "show_duration_summary": True},
    ),
    _f(
        "appointment", "Appointment Slot", "datetime", "Date, Time & Scheduling", "CalendarCheck",
        "Bookable time slot picker with duration, buffer, capacity, and timezone.",
        ["booking", "slot", "consultation", "interview"], True,
        ["options", "working_hours", "duration_minutes", "buffer_minutes", "slot_capacity", "notice_hours", "timezone", "cancellation_policy"],
        ["slot_layout", "available_color", "selected_color", "show_booking_summary"],
        {"options": ["10:00 AM", "02:00 PM", "04:30 PM"], "duration_minutes": 30, "buffer_minutes": 10, "slot_capacity": 1, "notice_hours": 2, "timezone": "Asia/Kolkata"},
        {"inherit_theme": True, "width": "full", "slot_layout": "grid", "show_booking_summary": True},
    ),
    _f(
        "availability", "Availability Scheduler", "datetime", "Date, Time & Scheduling", "CalendarDays",
        "Multi-slot weekly availability grid with exception dates and max bookings.",
        ["schedule", "hours", "weekly", "shifts"], True,
        ["weekly_days", "time_windows", "exception_dates", "recurring", "max_bookings", "timezone"],
        ["grid_density", "block_color", "show_legend"],
        {"weekly_days": ["Mon", "Tue", "Wed", "Thu", "Fri"], "time_windows": ["Morning", "Afternoon", "Evening"], "recurring": True, "max_bookings": 5, "timezone": "Asia/Kolkata"},
        {"inherit_theme": True, "width": "full", "show_legend": True},
    ),

    # CATEGORY F — Ratings, Feedback & Surveys (9)
    _f(
        "slider", "Slider", "scale", "Ratings & Surveys", "Sliders",
        "Interactive range slider with step, tick labels, and live value badge.",
        ["range", "scale_slider", "budget_slider"], True,
        ["min", "max", "step", "default_value", "tick_labels", "show_value_badge"],
        ["track_color", "active_track_color", "thumb_size", "thumb_shape", "track_thickness"],
        {"min": 0, "max": 100, "step": 1, "show_value_badge": True},
        {"inherit_theme": True, "width": "full", "thumb_shape": "circle", "track_thickness": 6},
    ),
    _f(
        "rating", "Numeric Rating", "scale", "Ratings & Surveys", "Award",
        "Numbered rating buttons with customizable range and endpoint labels.",
        ["score", "rate", "scale_number"], True,
        ["min", "max", "step", "default_value", "low_label", "high_label"],
        ["button_shape", "button_size", "selected_color", "orientation"],
        {"min": 1, "max": 5, "step": 1},
        {"inherit_theme": True, "width": "full", "button_shape": "rounded", "button_size": "md"},
    ),
    _f(
        "star_rating", "Star Rating", "scale", "Ratings & Surveys", "Star",
        "Visual star/heart/thumb rating with half-star and clearable support.",
        ["stars", "review", "feedback"], True,
        ["max", "min", "allow_half", "rating_labels", "default_value", "allow_clear"],
        ["star_size", "filled_color", "empty_color", "hover_color", "star_spacing", "rating_icon"],
        {"max": 5, "min": 1, "allow_half": False, "allow_clear": True},
        {"inherit_theme": True, "width": "full", "star_size": 28, "filled_color": "#f59e0b", "empty_color": "#cbd5e1", "rating_icon": "star"},
    ),
    _f(
        "emoji_rating", "Emoji Rating", "scale", "Ratings & Surveys", "Smile",
        "Sentiment selector with customizable emojis, values, and labels.",
        ["sentiment", "mood", "csat", "reaction"], True,
        ["emoji_options", "default_value", "show_labels"],
        ["emoji_size", "selected_bg_color", "hover_animation", "emoji_spacing", "label_placement"],
        {"show_labels": True},
        {"inherit_theme": True, "width": "full", "emoji_size": 28, "hover_animation": True, "label_placement": "below"},
    ),
    _f(
        "nps", "Net Promoter Score (NPS)", "scale", "Ratings & Surveys", "TrendingUp",
        "Standard 0–10 Net Promoter Score with detractor/passive/promoter bands.",
        ["promoter", "loyalty", "recommend"], True,
        ["min", "max", "low_label", "high_label", "show_classification"],
        ["button_shape", "use_color_gradient", "selected_color", "label_alignment"],
        {"min": 0, "max": 10, "low_label": "Not at all likely", "high_label": "Extremely likely", "show_classification": True},
        {"inherit_theme": True, "width": "full", "button_shape": "rounded", "use_color_gradient": True},
    ),
    _f(
        "opinion_scale", "Opinion Scale", "scale", "Ratings & Surveys", "Gauge",
        "Customizable numbered agreement or satisfaction scale with anchor labels.",
        ["agreement", "semantic_scale"], True,
        ["min", "max", "start_label", "middle_label", "end_label", "default_value"],
        ["orientation", "button_spacing", "selected_color"],
        {"min": 1, "max": 7, "start_label": "Strongly Disagree", "middle_label": "Neutral", "end_label": "Strongly Agree"},
        {"inherit_theme": True, "width": "full", "orientation": "horizontal", "button_spacing": 6},
    ),
    _f(
        "likert", "Likert Scale", "scale", "Ratings & Surveys", "ListChecks",
        "Multi-statement survey scale with table or card layout.",
        ["survey_scale", "statements", "psychometric"], True,
        ["statements", "options", "require_all_statements", "randomize_statements"],
        ["likert_layout", "striped_rows", "mobile_stacked"],
        {"statements": ["The onboarding experience was clear"], "options": ["Strongly Disagree", "Disagree", "Neutral", "Agree", "Strongly Agree"], "require_all_statements": False},
        {"inherit_theme": True, "width": "full", "likert_layout": "table", "striped_rows": True, "mobile_stacked": True},
    ),
    _f(
        "matrix", "Matrix Grid", "scale", "Ratings & Surveys", "Grid3X3",
        "Row-by-column evaluation grid supporting single or multi-select per row.",
        ["grid", "table_choice", "rubric"], True,
        ["rows", "columns", "selection_mode", "require_all_rows"],
        ["matrix_border", "cell_spacing", "header_bg_color", "row_hover", "responsive_mode"],
        {"rows": ["Ease of Use", "Performance", "Support"], "columns": ["Poor", "Fair", "Good", "Excellent"], "selection_mode": "single", "require_all_rows": False},
        {"inherit_theme": True, "width": "full", "row_hover": True, "responsive_mode": "scroll"},
    ),
    _f(
        "ranking", "Ranking Order", "scale", "Ratings & Surveys", "ArrowUpDown",
        "Priority ordering list with move controls, rank badges, and limits.",
        ["order", "priority", "sort", "preferences"], True,
        ["options", "min_ranked", "max_ranked", "randomize_initial", "require_complete"],
        ["show_rank_badges", "show_drag_handles", "card_style"],
        {"options": ["Priority 1", "Priority 2", "Priority 3"], "require_complete": False},
        {"inherit_theme": True, "width": "full", "show_rank_badges": True, "show_drag_handles": True},
    ),

    # CATEGORY G — File Uploads, Media & Signature (8)
    _f(
        "file_upload", "File Upload", "media", "Files, Media & Signature", "Upload",
        "Secure private file uploader with drag-and-drop, MIME & size limits.",
        ["upload", "attachment", "file"], True,
        ["allowed_types", "allowed_mimes", "max_size_mb", "multiple"],
        ["dropzone_height", "dropzone_border_style", "show_upload_icon", "show_progress_bar", "preview_card_style"],
        {"max_size_mb": 10, "multiple": False},
        {"inherit_theme": True, "width": "full", "dropzone_border_style": "dashed", "dropzone_height": "md"},
    ),
    _f(
        "multi_file_upload", "Multi-File Upload", "media", "Files, Media & Signature", "Files",
        "Multi-attachment uploader with file count bounds and combined limits.",
        ["bulk_upload", "attachments", "multiple_files"], True,
        ["min_files", "max_files", "max_size_mb", "combined_max_mb", "allowed_types", "allow_reorder"],
        ["upload_layout", "show_thumbnails", "dropzone_border_style"],
        {"min_files": 0, "max_files": 5, "max_size_mb": 10, "combined_max_mb": 25, "multiple": True},
        {"inherit_theme": True, "width": "full", "upload_layout": "list", "show_thumbnails": True, "dropzone_border_style": "dashed"},
    ),
    _f(
        "image_upload", "Image Upload", "media", "Files, Media & Signature", "ImagePlus",
        "Image uploader with format restrictions, dimensions, and preview grid.",
        ["photo", "picture", "avatar", "screenshot"], True,
        ["allowed_types", "max_size_mb", "max_width_px", "max_height_px", "max_files", "multiple"],
        ["preview_layout", "image_aspect_ratio", "thumbnail_size", "dropzone_border_style"],
        {"allowed_types": ".png,.jpg,.jpeg,.webp", "max_size_mb": 5, "max_files": 1},
        {"inherit_theme": True, "width": "full", "preview_layout": "grid", "image_aspect_ratio": "16/9"},
    ),
    _f(
        "audio_recording", "Audio Recording", "media", "Files, Media & Signature", "Mic",
        "Real browser MediaRecorder voice capture with playback and upload fallback.",
        ["voice_note", "microphone", "sound", "dictation"], True,
        ["max_duration_seconds", "allowed_types", "capture_mode", "allow_rerecord", "max_size_mb"],
        ["show_waveform", "show_timer", "recorder_accent_color"],
        {"max_duration_seconds": 120, "capture_mode": "record_or_upload", "allow_rerecord": True, "max_size_mb": 10},
        {"inherit_theme": True, "width": "full", "show_waveform": True, "show_timer": True},
    ),
    _f(
        "video_upload", "Video Upload", "media", "Files, Media & Signature", "Video",
        "Video clip uploader with format, size, and inline playback preview.",
        ["clip", "recording", "mp4", "movie"], True,
        ["allowed_types", "max_size_mb", "max_duration_seconds", "allow_device_capture"],
        ["show_video_preview", "dropzone_border_style", "show_progress_bar"],
        {"allowed_types": ".mp4,.webm,.mov", "max_size_mb": 10, "max_duration_seconds": 180},
        {"inherit_theme": True, "width": "full", "show_video_preview": True, "dropzone_border_style": "dashed"},
    ),
    _f(
        "document_upload", "Document Upload", "media", "Files, Media & Signature", "FileText",
        "PDF and Office document uploader with type labels and metadata cards.",
        ["pdf", "resume", "cv", "kyc", "contract", "invoice"], True,
        ["allowed_types", "max_size_mb", "max_files", "document_type_label", "multiple"],
        ["show_document_icons", "show_file_metadata", "dropzone_border_style"],
        {"allowed_types": ".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt", "max_size_mb": 10, "max_files": 1, "document_type_label": "Supporting Document"},
        {"inherit_theme": True, "width": "full", "show_document_icons": True, "show_file_metadata": True, "dropzone_border_style": "dashed"},
    ),
    _f(
        "drawing", "Drawing Pad", "media", "Files, Media & Signature", "Paintbrush",
        "Interactive HTML5 canvas sketching pad with pen colors, undo, and clear.",
        ["sketch", "canvas", "annotate", "whiteboard"], True,
        ["canvas_width", "canvas_height", "pen_size", "allowed_pen_colors", "allow_eraser", "output_format"],
        ["canvas_bg_color", "canvas_grid", "show_toolbar"],
        {"canvas_width": 600, "canvas_height": 220, "pen_size": 3, "allowed_pen_colors": ["#1e293b", "#4f46e5", "#059669", "#dc2626"], "allow_eraser": True, "output_format": "image/png"},
        {"inherit_theme": True, "width": "full", "canvas_bg_color": "#ffffff", "canvas_grid": False, "show_toolbar": True},
    ),
    _f(
        "signature", "Electronic Signature", "media", "Files, Media & Signature", "PenTool",
        "Drawn or typed electronic signature with timestamp and acknowledgment.",
        ["sign", "esign", "autograph", "approval"], True,
        ["signature_mode", "require_signer_name", "acknowledgment_text", "record_timestamp", "output_format"],
        ["canvas_height", "pen_thickness", "ink_color", "show_baseline", "canvas_bg_color"],
        {"signature_mode": "both", "require_signer_name": False, "acknowledgment_text": "I confirm this electronic signature represents my intent.", "record_timestamp": True, "output_format": "image/png"},
        {"inherit_theme": True, "width": "full", "canvas_height": 140, "pen_thickness": 2.2, "ink_color": "#0f172a", "show_baseline": True, "canvas_bg_color": "#ffffff"},
    ),

    # CATEGORY H — Consent, Validation & System Fields (6)
    _f(
        "consent_checkbox", "Consent Checkbox", "compliance", "Consent & System", "ShieldCheck",
        "Explicit opt-in consent checkbox with policy version and purpose.",
        ["gdpr", "dpdp", "opt_in", "privacy", "agreement"], True,
        ["consent_statement", "policy_version", "policy_url", "consent_purpose"],
        ["checkbox_size", "checked_color", "policy_link_color"],
        {"consent_statement": "I explicitly consent to the collection and processing of my response.", "policy_version": "1.0", "consent_purpose": "Form submission processing"},
        {"inherit_theme": True, "width": "full", "checkbox_size": "md"},
    ),
    _f(
        "terms_acceptance", "Terms Acceptance", "compliance", "Consent & System", "ScrollText",
        "Scrollable terms & conditions preview with versioned acceptance.",
        ["tos", "terms", "legal", "waiver", "nda"], True,
        ["terms_content", "terms_url", "terms_version", "show_scrollable_preview", "record_timestamp"],
        ["terms_container_height", "checkbox_size", "link_color"],
        {"terms_version": "1.0", "show_scrollable_preview": True, "record_timestamp": True, "terms_content": "By submitting this form, you agree to our Terms of Service and Privacy Policy."},
        {"inherit_theme": True, "width": "full", "terms_container_height": 120},
    ),
    _f(
        "anti_spam", "Anti-Spam Verification", "compliance", "Consent & System", "ShieldAlert",
        "Server-verified anti-spam challenge with honeypot and rate-limit hooks.",
        ["captcha", "bot_protection", "human_check", "honeypot"], True,
        ["verification_method", "enable_honeypot", "failure_message"],
        ["challenge_style", "show_status_badge"],
        {"verification_method": "challenge_and_honeypot", "enable_honeypot": True, "failure_message": "Please complete the human verification check."},
        {"inherit_theme": True, "width": "full", "challenge_style": "card", "show_status_badge": True},
    ),
    _f(
        "custom_validation", "Custom Validation Field", "compliance", "Consent & System", "CheckCircle2",
        "Input validated against a safe AST rule expression with live test UI.",
        ["rule_input", "regex_field", "validated_text"], True,
        ["validation_expression", "pattern", "validation_message", "test_sample"],
        ["show_validation_badge", "success_border_color", "error_border_color"],
        {"validation_expression": "", "validation_message": "Value does not satisfy custom validation rule."},
        {"inherit_theme": True, "width": "full", "show_validation_badge": True},
    ),
    _f(
        "hidden", "Hidden Field", "advanced", "Consent & System", "EyeOff",
        "Editor-only hidden field populated via default value or URL parameter.",
        ["utm", "tracking", "param", "invisible"], True,
        ["default_value", "url_param", "metadata_source", "data_type", "include_in_export"],
        ["show_editor_badge"],
        {"data_type": "string", "include_in_export": True},
        {"inherit_theme": True, "width": "full", "show_editor_badge": True},
    ),
    _f(
        "unique_id", "Unique Identifier", "advanced", "Consent & System", "Fingerprint",
        "Backend-generated unique reference ID with custom prefix and length.",
        ["ticket_id", "reference_number", "serial", "uuid"], False,
        ["prefix", "id_length", "generation_pattern", "generation_mode", "uniqueness_scope"],
        ["show_copy_button", "editor_only"],
        {"prefix": "ANV", "id_length": 8, "generation_pattern": "PREFIX-YEAR-HEX", "generation_mode": "random", "uniqueness_scope": "form"},
        {"inherit_theme": True, "width": "half", "show_copy_button": True, "editor_only": False},
    ),

    # CATEGORY I — Dynamic, Relational & Payment Fields (4)
    _f(
        "repeating_group", "Repeating Field Group", "advanced", "Dynamic & Payments", "Repeat",
        "Repeatable multi-item entry group with min/max count and numbering.",
        ["repeater", "line_items", "subform", "rows"], True,
        ["min_items", "max_items", "default_items", "allow_add", "allow_remove", "item_label_placeholder", "item_detail_placeholder"],
        ["group_card_style", "show_item_numbers", "collapsible_items"],
        {"min_items": 1, "max_items": 10, "default_items": 1, "allow_add": True, "allow_remove": True},
        {"inherit_theme": True, "width": "full", "show_item_numbers": True, "group_card_style": "bordered"},
    ),
    _f(
        "dynamic_collection", "Dynamic Collection", "advanced", "Dynamic & Payments", "Layers",
        "Structured list or grid collection with reordering and dataset mapping.",
        ["collection", "list_items", "entries"], True,
        ["dataset_table_id", "min_items", "max_items", "allow_reorder", "empty_state_text"],
        ["collection_layout", "show_drag_handles", "card_style"],
        {"min_items": 0, "max_items": 20, "allow_reorder": True, "empty_state_text": "No items added yet"},
        {"inherit_theme": True, "width": "full", "collection_layout": "list", "show_drag_handles": True},
    ),
    _f(
        "relational_record", "Relational Record Selector", "advanced", "Dynamic & Payments", "Link",
        "Links form responses to records in an authorized Data Studio table.",
        ["foreign_key", "relation", "lookup_record", "crm"], True,
        ["dataset_table_id", "display_column", "value_column", "selection_mode", "filter_rule", "options"],
        ["record_card_style", "show_record_meta", "show_search"],
        {"selection_mode": "single", "options": ["Record #101 — Acme Corp", "Record #102 — Horizon Labs"]},
        {"inherit_theme": True, "width": "full", "record_card_style": "select", "show_record_meta": True},
    ),
    _f(
        "payment_checkout", "Payment Checkout Field", "advanced", "Dynamic & Payments", "CreditCard",
        "SampattuPay sandbox checkout summary with fixed or calculated amount.",
        ["pay", "checkout", "sampattupay", "upi", "billing"], True,
        ["gateway", "amount_mode", "fixed_amount", "amount_formula", "currency", "payment_description", "require_payment", "success_message", "failure_message", "expiration_minutes"],
        ["summary_card_style", "amount_font_size", "checkout_button_label", "checkout_button_color"],
        {"gateway": "sampattupay_sandbox", "amount_mode": "fixed", "fixed_amount": 499, "currency": "INR", "payment_description": "Order Payment (Sandbox)", "require_payment": False, "expiration_minutes": 30},
        {"inherit_theme": True, "width": "full", "summary_card_style": "card", "checkout_button_label": "Proceed to Sandbox Checkout"},
    ),

    # CATEGORY J — Quiz & Assessment Fields (2)
    _f(
        "quiz_question", "Quiz Question", "assessment", "Quiz & Assessment", "HelpCircle",
        "Graded multiple-choice question with private answer key and points.",
        ["exam", "test", "trivia", "mcq"], True,
        ["question_type", "options", "correct_answer", "explanation", "points", "randomize_options", "answer_reveal_policy"],
        ["question_card_style", "orientation", "correct_color", "incorrect_color", "show_points_badge"],
        {"question_type": "single_choice", "options": ["A", "B", "C"], "correct_answer": "A", "points": 5, "answer_reveal_policy": "after_submit"},
        {"inherit_theme": True, "width": "full", "show_points_badge": True, "correct_color": "#059669", "incorrect_color": "#dc2626"},
    ),
    _f(
        "scored_question", "Scored Question", "assessment", "Quiz & Assessment", "Target",
        "Weighted assessment question supporting partial and negative scoring.",
        ["weighted", "rubric", "assessment", "points"], True,
        ["options", "option_weights", "points", "min_score", "max_score", "partial_scoring", "negative_scoring"],
        ["question_card_style", "show_score_badge", "orientation"],
        {"options": ["Low", "Medium", "High"], "option_weights": {"Low": 1, "Medium": 3, "High": 5}, "points": 5, "partial_scoring": True, "negative_scoring": False},
        {"inherit_theme": True, "width": "full", "show_score_badge": True},
    ),

    # CATEGORY K — Layout & Content Blocks (9)
    _f(
        "section", "Section Container", "layout", "Layout & Content", "LayoutTemplate",
        "Visual section divider with heading, description, and collapsible option.",
        ["group", "step", "panel", "fieldset"], False,
        ["label", "description", "collapsible", "default_collapsed", "multi_step_break"],
        ["container_bg", "border_radius", "padding", "section_columns", "heading_color"],
        {"collapsible": False, "default_collapsed": False, "multi_step_break": False},
        {"inherit_theme": True, "width": "full", "padding": 16, "section_columns": 1},
    ),
    _f(
        "heading", "Heading", "content", "Layout & Content", "Heading",
        "Display heading block with configurable semantic level (H1–H4).",
        ["title", "header", "h1", "h2", "banner"], False,
        ["label", "heading_level"],
        ["font_family", "font_size", "font_weight", "text_color", "text_align", "letter_spacing"],
        {"heading_level": "h2"},
        {"inherit_theme": True, "width": "full", "font_size": 20, "font_weight": "600", "text_align": "left"},
    ),
    _f(
        "paragraph", "Paragraph", "content", "Layout & Content", "AlignJustify",
        "Formatted instructional text block with safe link support.",
        ["text_block", "instructions", "copy", "description"], False,
        ["content"],
        ["font_family", "font_size", "line_height", "text_align", "text_color", "max_text_width"],
        {"content": "Provide helpful instructions or context for your respondents here."},
        {"inherit_theme": True, "width": "full", "font_size": 14, "line_height": 1.6, "text_align": "left"},
    ),
    _f(
        "divider", "Divider", "content", "Layout & Content", "Minus",
        "Horizontal separator line with style, thickness, color, and optional label.",
        ["separator", "hr", "line", "spacer"], False,
        ["divider_label", "divider_orientation"],
        ["line_thickness", "line_color", "line_style", "divider_width", "vertical_spacing"],
        {"divider_label": "", "divider_orientation": "horizontal"},
        {"inherit_theme": True, "width": "full", "line_thickness": 1, "line_style": "solid", "divider_width": 100, "vertical_spacing": 12},
    ),
    _f(
        "callout", "Callout Block", "content", "Layout & Content", "Info",
        "Highlighted notice banner with tone presets and optional safe action link.",
        ["alert", "notice", "banner", "tip", "warning"], False,
        ["label", "description", "callout_type", "action_label", "action_url"],
        ["callout_preset", "background_color", "border_color", "padding"],
        {"callout_type": "info", "description": "Important guidance for respondents."},
        {"inherit_theme": True, "width": "full", "callout_preset": "info", "padding": 16},
    ),
    _f(
        "image_block", "Image Block", "content", "Layout & Content", "FileImage",
        "Static visual media block with alt text, caption, and aspect ratio.",
        ["banner_image", "logo", "illustration", "graphic"], False,
        ["url", "alt_text", "caption", "link_url"],
        ["image_aspect_ratio", "object_fit", "border_radius", "alignment", "max_height"],
        {"url": "", "alt_text": "", "caption": ""},
        {"inherit_theme": True, "width": "full", "image_aspect_ratio": "16/9", "object_fit": "cover", "border_radius": 12, "alignment": "center"},
    ),
    _f(
        "video_embed", "Video Embed", "content", "Layout & Content", "PlayCircle",
        "Privacy-safe video embed restricted to YouTube, Vimeo, and Loom.",
        ["youtube", "vimeo", "loom", "media_embed"], False,
        ["url", "provider", "show_controls", "privacy_enhanced"],
        ["video_aspect_ratio", "border_radius", "alignment"],
        {"url": "", "provider": "youtube", "show_controls": True, "privacy_enhanced": True},
        {"inherit_theme": True, "width": "full", "video_aspect_ratio": "16/9", "border_radius": 12},
    ),
    _f(
        "sanitized_html", "Sanitized HTML Block", "content", "Layout & Content", "Code",
        "Safe HTML markup block strictly sanitized on both client and server.",
        ["html", "custom_markup", "embed_text"], False,
        ["content"],
        ["background_color", "padding", "border_radius", "text_align"],
        {"content": "<p><strong>Note:</strong> Safe formatted markup is allowed; scripts are stripped.</p>"},
        {"inherit_theme": True, "width": "full", "padding": 14, "border_radius": 12},
    ),
    _f(
        "progress_indicator", "Progress Indicator", "content", "Layout & Content", "BarChart2",
        "Live completion tracker supporting linear bar, circular, or step dots.",
        ["progress", "stepper_bar", "completion", "meter"], False,
        ["progress_method", "step_labels", "show_percentage", "completion_message"],
        ["progress_style", "active_color", "inactive_color", "track_thickness", "label_position"],
        {"progress_method": "answered", "step_labels": ["Step 1", "Step 2", "Step 3"], "show_percentage": True, "completion_message": "All set!"},
        {"inherit_theme": True, "width": "full", "progress_style": "linear", "track_thickness": 8, "label_position": "top"},
    ),
]

FIELD_TYPE_MAP: dict[str, dict[str, Any]] = {f["type"]: f for f in FIELD_TYPES}
VALID_FIELD_TYPES = set(FIELD_TYPE_MAP.keys())
NON_INPUT_FIELD_TYPES = {f["type"] for f in FIELD_TYPES if not f["has_input"]}


def _is_safe_color(val: Any) -> bool:
    if val in (None, ""):
        return True
    if not isinstance(val, str):
        return False
    s = val.strip()
    low = s.lower()
    if any(bad in low for bad in UNSAFE_CSS_PATTERNS):
        return False
    return bool(HEX_COLOR_RE.match(s) or RGBA_COLOR_RE.match(s) or low in NAMED_SAFE_COLORS)


def _has_unsafe_css(val: Any) -> bool:
    if not isinstance(val, str):
        return False
    low = val.lower()
    return any(bad in low for bad in UNSAFE_CSS_PATTERNS)


def validate_design_config(design: Any, field_key: str) -> list[str]:
    """Validate structured field design settings and block arbitrary CSS/JS injection."""
    errors: list[str] = []
    if design is None:
        return errors
    if not isinstance(design, dict):
        return [f"Field '{field_key}' design must be an object."]

    color_keys = {
        "label_color", "input_text_color", "placeholder_color", "description_color",
        "error_color", "background_color", "border_color", "focus_ring_color",
        "hover_border_color", "error_border_color", "success_border_color",
        "selected_color", "unselected_color", "filled_color", "empty_color",
        "hover_color", "track_color", "active_track_color", "active_color",
        "inactive_color", "line_color", "ink_color", "canvas_bg_color",
        "toolbar_bg", "result_bg_color", "container_bg", "heading_color",
        "text_color", "correct_color", "incorrect_color", "checked_color",
        "policy_link_color", "link_color", "checkout_button_color",
        "selected_range_color", "available_color", "block_color",
        "active_segment_color", "selected_item_color", "selected_bg_color",
        "header_bg_color", "recorder_accent_color", "formula_error_color",
    }
    numeric_bounds = {
        "font_size": (10, 72),
        "border_width": (0, 8),
        "border_radius": (0, 48),
        "padding": (0, 64),
        "margin": (0, 64),
        "spacing": (0, 48),
        "line_height": (1.0, 3.0),
        "letter_spacing": (-2.0, 10.0),
        "custom_width_percent": (20, 100),
        "track_thickness": (2, 24),
        "line_thickness": (1, 12),
        "divider_width": (10, 100),
        "editor_height": (100, 600),
        "canvas_height": (80, 500),
        "star_size": (14, 56),
        "emoji_size": (16, 56),
        "box_size": (28, 72),
        "box_spacing": (2, 24),
    }

    for k, v in design.items():
        if k == "responsive":
            if not isinstance(v, dict):
                errors.append(f"Field '{field_key}' design.responsive must be an object.")
                continue
            for bp, bp_cfg in v.items():
                if bp not in ("desktop", "tablet", "mobile"):
                    errors.append(f"Field '{field_key}' has unsupported responsive breakpoint '{bp}'.")
                elif bp_cfg is not None:
                    errors.extend(validate_design_config(bp_cfg, f"{field_key}.responsive.{bp}"))
            continue
        if isinstance(v, str) and _has_unsafe_css(v):
            errors.append(f"Field '{field_key}' design.{k} contains disallowed CSS/script tokens.")
            continue
        if k in color_keys and not _is_safe_color(v):
            errors.append(f"Field '{field_key}' design.{k} must be a valid HEX or RGB(A) color.")
        elif k == "width" and v not in (None, "") and v not in ALLOWED_WIDTHS:
            errors.append(f"Field '{field_key}' design.width '{v}' is invalid.")
        elif k in ("alignment", "text_align") and v not in (None, "") and v not in ALLOWED_ALIGNMENTS:
            errors.append(f"Field '{field_key}' design.{k} '{v}' is invalid.")
        elif k == "label_position" and v not in (None, "") and v not in ALLOWED_LABEL_POSITIONS:
            errors.append(f"Field '{field_key}' design.label_position '{v}' is invalid.")
        elif k in ("border_style", "line_style", "dropzone_border_style") and v not in (None, "") and v not in ALLOWED_BORDER_STYLES:
            errors.append(f"Field '{field_key}' design.{k} '{v}' is invalid.")
        elif k == "input_style" and v not in (None, "") and v not in ALLOWED_INPUT_STYLES:
            errors.append(f"Field '{field_key}' design.input_style '{v}' is invalid.")
        elif k in numeric_bounds and v not in (None, ""):
            lo, hi = numeric_bounds[k]
            try:
                num = float(v)
                if num < lo or num > hi:
                    errors.append(f"Field '{field_key}' design.{k} must be between {lo} and {hi}.")
            except (TypeError, ValueError):
                errors.append(f"Field '{field_key}' design.{k} must be numeric.")
    return errors


def validate_safe_regex(pattern: str, field_key: str) -> str | None:
    """Validate regex syntax and reject obvious catastrophic backtracking patterns."""
    if not pattern:
        return None
    if len(pattern) > 256:
        return f"Field '{field_key}' regex pattern exceeds 256 characters."
    # Basic ReDoS guard against nested quantifiers like (a+)+ or (.*)*
    if re.search(r"\([^)]*[+*][^)]*\)[+*?]", pattern):
        return f"Field '{field_key}' regex pattern contains unsafe nested quantifiers."
    try:
        re.compile(pattern)
    except re.error as exc:
        return f"Field '{field_key}' has invalid regex pattern: {exc}."
    return None


def validate_field_config(field_def: dict[str, Any]) -> list[str]:
    """Server-side validation of field-specific properties and design configuration."""
    errors: list[str] = []
    key = str(field_def.get("key") or "unknown")
    ftype = field_def.get("type")

    # Validate design object if present
    if "design" in field_def:
        errors.extend(validate_design_config(field_def.get("design"), key))

    # Validate min/max numeric consistency
    min_v, max_v = field_def.get("min"), field_def.get("max")
    if min_v not in (None, "") and max_v not in (None, ""):
        try:
            if float(min_v) > float(max_v):
                errors.append(f"Field '{key}' min ({min_v}) cannot be greater than max ({max_v}).")
        except (TypeError, ValueError):
            errors.append(f"Field '{key}' min/max must be numeric.")

    # Validate min_length / max_length
    min_l, max_l = field_def.get("min_length"), field_def.get("max_length")
    if min_l not in (None, "") and max_l not in (None, ""):
        try:
            if int(min_l) < 0 or int(max_l) < 0 or int(min_l) > int(max_l):
                errors.append(f"Field '{key}' min_length/max_length range is invalid.")
        except (TypeError, ValueError):
            errors.append(f"Field '{key}' min_length/max_length must be integers.")

    # Validate safe regex pattern
    if field_def.get("pattern"):
        reg_err = validate_safe_regex(str(field_def["pattern"]), key)
        if reg_err:
            errors.append(reg_err)

    # Video embed allowlist
    if ftype == "video_embed" and field_def.get("url"):
        parsed = urlparse(str(field_def["url"]).strip())
        if parsed.scheme not in ("https", "http") or (parsed.hostname or "").lower() not in ALLOWED_VIDEO_HOSTS:
            errors.append(
                f"Field '{key}' video_embed URL must be from an approved provider (YouTube, Vimeo, or Loom)."
            )

    # Never allow preselected optional consent
    if ftype == "consent_checkbox" and not field_def.get("required") and field_def.get("default_value") is True:
        errors.append(f"Field '{key}' optional consent checkbox cannot be preselected by default.")

    # Upload max_size_mb bounds
    if field_def.get("max_size_mb") not in (None, ""):
        try:
            mb = float(field_def["max_size_mb"])
            if mb <= 0 or mb > 50:
                errors.append(f"Field '{key}' max_size_mb must be between 1 and 50.")
        except (TypeError, ValueError):
            errors.append(f"Field '{key}' max_size_mb must be numeric.")

    return errors


def sanitize_public_schema(schema: dict[str, Any]) -> dict[str, Any]:
    """Return a copy of schema with private quiz answer keys and internal scoring rules removed."""
    if not isinstance(schema, dict):
        return {"fields": []}
    public_fields = []
    private_keys = {"correct_answer", "option_weights", "scoring_rules"}
    for f in schema.get("fields", []):
        if not isinstance(f, dict):
            continue
        cleaned = {k: v for k, v in f.items() if k not in private_keys}
        if f.get("type") == "quiz_question" and f.get("answer_reveal_policy") == "never":
            cleaned.pop("explanation", None)
        public_fields.append(cleaned)
    return {**schema, "fields": public_fields}

