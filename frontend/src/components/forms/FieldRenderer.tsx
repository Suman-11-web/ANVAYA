import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Calculator,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Database,
  Eraser,
  Eye,
  EyeOff,
  File,
  FileAudio,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Globe,
  Info,
  Link2,
  Loader2,
  Mail,
  MapPin,
  Mic,
  Minus,
  PenTool,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { apiUrl } from "../../lib/api";
import {
  getShadowCss,
  resolveFieldDesign,
  safePreviewFormula,
  type FieldDesignConfig,
  type GlobalFormTheme,
  type ViewportMode,
} from "../../lib/fieldDesignEngine";
import { getFieldSpec } from "../../lib/fieldSpecs";

export interface UploadedFileMeta {
  file_id: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  field_key?: string;
  upload_session_token?: string;
  preview_url?: string;
}

export interface FormFieldSchema {
  key: string;
  type: string;
  label: string;
  description?: string;
  placeholder?: string;
  required?: boolean;
  default_value?: any;
  options?: string[];
  min?: number;
  max?: number;
  step?: number;
  formula?: string;
  allowed_types?: string;
  max_size_mb?: number;
  multiple?: boolean;
  validation_message?: string;
  width?: "full" | "half" | "one_third" | "two_thirds" | "custom";
  currency?: string;
  rows?: string[];
  columns?: string[];
  correct_answer?: string;
  points?: number;
  content?: string;
  url?: string;
  design?: FieldDesignConfig;
  [key: string]: any;
}

export interface FieldRendererProps {
  field: FormFieldSchema;
  value: any;
  onChange: (val: any) => void;
  error?: string;
  mode?: "public" | "studio" | "preview";
  formSlug?: string;
  accentColor?: string;
  inputRadius?: string;
  disabled?: boolean;
  allAnswers?: Record<string, any>;
  formTheme?: GlobalFormTheme;
  viewport?: ViewportMode;
}

const UPLOAD_TYPES = new Set([
  "file_upload",
  "multi_file_upload",
  "document_upload",
  "image_upload",
  "audio_recording",
  "video_upload",
]);

function formatBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getDefaultAccept(type: string, custom?: string): string {
  if (custom && custom.trim()) return custom.trim();
  switch (type) {
    case "document_upload":
      return ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.rtf,.odt";
    case "image_upload":
      return "image/png,image/jpeg,image/webp,image/gif";
    case "audio_recording":
      return "audio/mpeg,audio/wav,audio/ogg,audio/webm,audio/mp4";
    case "video_upload":
      return "video/mp4,video/webm,video/quicktime";
    default:
      return ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.png,.jpg,.jpeg,.webp,.gif,.zip";
  }
}

function getUploadTypeMeta(type: string, customDocLabel?: string) {
  switch (type) {
    case "document_upload":
      return {
        title: customDocLabel ? `Upload ${customDocLabel}` : "Drop your document here or browse",
        hint: "PDF, DOCX, XLSX, PPTX, TXT, CSV",
        icon: FileText,
      };
    case "image_upload":
      return {
        title: "Drop images here or browse",
        hint: "PNG, JPG, WebP, GIF",
        icon: FileImage,
      };
    case "audio_recording":
      return {
        title: "Upload an audio file or record",
        hint: "MP3, WAV, OGG, WebM, M4A",
        icon: FileAudio,
      };
    case "video_upload":
      return {
        title: "Drop a video file here or browse",
        hint: "MP4, WebM, MOV",
        icon: FileVideo,
      };
    case "multi_file_upload":
      return {
        title: "Drop multiple files here or browse",
        hint: "Documents, images, spreadsheets, archives",
        icon: Upload,
      };
    default:
      return {
        title: "Drag & drop a file here, or click to browse",
        hint: "PDF, Office docs, images, CSV, TXT, ZIP",
        icon: Upload,
      };
  }
}

function getSafeEmbedUrl(rawUrl?: string, privacyEnhanced = true): string | null {
  if (!rawUrl) return null;
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.toLowerCase();
    if (host.includes("youtube.com") || host.includes("youtu.be")) {
      const id = host.includes("youtu.be") ? u.pathname.slice(1) : u.searchParams.get("v");
      if (!id) return null;
      const base = privacyEnhanced ? "https://www.youtube-nocookie.com/embed/" : "https://www.youtube.com/embed/";
      return `${base}${encodeURIComponent(id)}`;
    }
    if (host.includes("vimeo.com")) {
      const id = u.pathname.split("/").filter(Boolean).pop();
      if (!id) return null;
      return `https://player.vimeo.com/video/${encodeURIComponent(id)}`;
    }
    if (host.includes("loom.com")) {
      const id = u.pathname.split("/").filter(Boolean).pop();
      if (!id) return null;
      return `https://www.loom.com/embed/${encodeURIComponent(id)}`;
    }
    return null;
  } catch {
    return null;
  }
}

function stripUnsafeHtml(html: string): string {
  return (html || "")
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript:/gi, "");
}

/* ---------------- Real File & Document Upload Component ---------------- */
function FileUploadField({
  field,
  value,
  onChange,
  mode,
  formSlug,
  accentColor,
  disabled,
  design,
}: {
  field: FormFieldSchema;
  value: any;
  onChange: (val: any) => void;
  mode: "public" | "studio" | "preview";
  formSlug?: string;
  accentColor: string;
  disabled?: boolean;
  design: FieldDesignConfig;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadError, setUploadError] = useState("");
  const [failedFiles, setFailedFiles] = useState<File[]>([]);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    if (!recording) {
      setRecordSeconds(0);
      return;
    }
    const maxSecs = Number(field.max_duration_seconds || 120);
    const id = setInterval(() => {
      setRecordSeconds((s) => {
        if (s + 1 >= maxSecs && recorderRef.current) {
          recorderRef.current.stop();
          setRecording(false);
        }
        return s + 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [recording, field.max_duration_seconds]);

  const isMulti = field.type === "multi_file_upload" || Boolean(field.multiple);
  const maxMb = Number(field.max_size_mb || 10);
  const acceptAttr = getDefaultAccept(field.type, field.allowed_types);
  const meta = getUploadTypeMeta(field.type, field.document_type_label);
  const MetaIcon = meta.icon;

  const files: UploadedFileMeta[] = Array.isArray(value)
    ? value
    : value && typeof value === "object" && value.file_id
    ? [value]
    : [];

  const cancelUpload = () => {
    if (xhrRef.current) {
      xhrRef.current.abort();
      xhrRef.current = null;
    }
    setUploading(false);
    setProgress(0);
    setUploadError("Upload cancelled. Select a file or click Retry to try again.");
  };

  const uploadSingleFile = (file: File): Promise<UploadedFileMeta> => {
    return new Promise((resolve, reject) => {
      if (file.size > maxMb * 1024 * 1024) {
        reject(new Error(`"${file.name}" exceeds the ${maxMb} MB maximum file size.`));
        return;
      }

      if (mode !== "public" || !formSlug) {
        let pct = 20;
        setProgress(pct);
        const timer = setInterval(() => {
          pct = Math.min(100, pct + 35);
          setProgress(pct);
          if (pct >= 100) {
            clearInterval(timer);
            const previewUrl =
              file.type.startsWith("image/") || file.type.startsWith("audio/") || file.type.startsWith("video/")
                ? URL.createObjectURL(file)
                : undefined;
            resolve({
              file_id: `preview-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              original_name: file.name,
              mime_type: file.type || "application/octet-stream",
              size_bytes: file.size,
              field_key: field.key,
              preview_url: previewUrl,
            });
          }
        }, 90);
        return;
      }

      const xhr = new XMLHttpRequest();
      xhrRef.current = xhr;
      const fd = new FormData();
      fd.append("file", file);
      fd.append("field_key", field.key);

      xhr.open("POST", apiUrl(`/api/v1/forms/public/${encodeURIComponent(formSlug)}/upload/`));
      xhr.timeout = 60000;
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable) {
          setProgress(Math.round((ev.loaded / ev.total) * 100));
        }
      };
      xhr.onload = () => {
        xhrRef.current = null;
        try {
          const data = JSON.parse(xhr.responseText || "{}");
          if (xhr.status >= 200 && xhr.status < 300) {
            const previewUrl = file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined;
            resolve({ ...data, preview_url: previewUrl });
          } else {
            reject(new Error(data.detail || `Upload failed (${xhr.status})`));
          }
        } catch {
          reject(new Error(`Upload failed (${xhr.status})`));
        }
      };
      xhr.onerror = () => {
        xhrRef.current = null;
        reject(new Error("Network interruption while uploading file."));
      };
      xhr.ontimeout = () => {
        xhrRef.current = null;
        reject(new Error("Upload timed out. Check your connection and retry."));
      };
      xhr.onabort = () => {
        xhrRef.current = null;
        reject(new Error("Upload cancelled."));
      };
      xhr.send(fd);
    });
  };

  const handleFiles = async (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList || []);
    if (!incoming.length) return;
    if (isMulti && field.max_files && files.length + incoming.length > Number(field.max_files)) {
      setUploadError(`Maximum ${field.max_files} files allowed.`);
      return;
    }
    setUploadError("");
    setFailedFiles([]);
    setUploading(true);
    setProgress(5);

    const toUpload = isMulti ? incoming : [incoming[0]];
    const uploaded: UploadedFileMeta[] = [];

    try {
      for (const f of toUpload) {
        const res = await uploadSingleFile(f);
        uploaded.push(res);
      }
      if (isMulti) {
        onChange([...files, ...uploaded]);
      } else {
        onChange(uploaded[0]);
      }
    } catch (err: any) {
      setFailedFiles(toUpload);
      setUploadError(err?.message || "Failed to upload file.");
    } finally {
      setUploading(false);
      setProgress(0);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const removeFile = (fileId: string) => {
    const remaining = files.filter((f) => f.file_id !== fileId);
    onChange(isMulti ? remaining : remaining[0] || null);
  };

  const toggleRecording = async () => {
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        const audioFile = new globalThis.File([blob], `voice-recording-${Date.now()}.webm`, { type: "audio/webm" });
        handleFiles([audioFile]);
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      setUploadError("Microphone access was denied or is unavailable. You can upload an audio file instead.");
    }
  };

  const dropPad =
    design.dropzone_height === "sm" ? "p-3" : design.dropzone_height === "lg" ? "p-8" : "p-5";
  const dropBorderStyle = design.dropzone_border_style === "solid" ? "border-solid" : "border-dashed";

  return (
    <div className="space-y-2.5">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!disabled && e.dataTransfer.files?.length) {
            handleFiles(e.dataTransfer.files);
          }
        }}
        onClick={() => !disabled && !uploading && inputRef.current?.click()}
        className={`relative rounded-xl border-2 ${dropBorderStyle} ${dropPad} text-center transition-all cursor-pointer ${
          dragging
            ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30"
            : "border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40 hover:border-indigo-400 dark:hover:border-indigo-500/70"
        } ${disabled ? "opacity-60 pointer-events-none" : ""}`}
        style={{
          borderRadius: design.border_radius !== undefined ? `${design.border_radius}px` : undefined,
          borderColor: design.border_color || undefined,
          backgroundColor: design.background_color || undefined,
        }}
      >
        <input
          ref={inputRef}
          type="file"
          className="hidden"
          accept={acceptAttr}
          multiple={isMulti}
          disabled={disabled}
          data-testid={`file-input-${field.key}`}
          onChange={(e) => {
            if (e.target.files?.length) handleFiles(e.target.files);
          }}
        />
        <div className="flex flex-col items-center gap-2">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-sm"
            style={{ backgroundColor: accentColor }}
          >
            {uploading ? <Loader2 className="w-5 h-5 animate-spin" /> : <MetaIcon className="w-5 h-5" />}
          </div>
          <div className="text-sm font-medium text-slate-800 dark:text-slate-100">
            {uploading ? `Uploading... ${progress}%` : meta.title}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {field.allowed_types ? `Accepted: ${field.allowed_types}` : meta.hint} · Max {maxMb} MB
            {isMulti ? ` · Up to ${field.max_files || 5} files` : ""}
          </div>
          <div className="flex items-center gap-2 mt-1">
            {!(field.type === "audio_recording" && field.capture_mode === "record_only") && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  inputRef.current?.click();
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
              >
                Browse files
              </button>
            )}
            {field.type === "audio_recording" && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleRecording();
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition ${
                  recording ? "bg-rose-600 text-white" : "bg-indigo-600 text-white hover:bg-indigo-700"
                }`}
              >
                <Mic className="w-3.5 h-3.5" />
                {recording
                  ? `Stop (${recordSeconds}s / ${field.max_duration_seconds || 120}s)`
                  : "Record Audio"}
              </button>
            )}
          </div>
        </div>

        {uploading && (
          <div className="mt-3 space-y-2">
            <div className="w-full max-w-xs mx-auto h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full transition-all duration-150 rounded-full"
                style={{ width: `${progress}%`, backgroundColor: accentColor }}
              />
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                cancelUpload();
              }}
              className="text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:underline"
            >
              Cancel upload
            </button>
          </div>
        )}
      </div>

      {uploadError && (
        <div className="flex items-center justify-between gap-2 text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 rounded-lg px-3 py-2">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="truncate">{uploadError}</span>
          </div>
          {failedFiles.length > 0 && (
            <button
              type="button"
              onClick={() => handleFiles(failedFiles)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-600 text-white font-medium hover:bg-rose-700 shrink-0"
            >
              <RefreshCw className="w-3 h-3" /> Retry
            </button>
          )}
        </div>
      )}

      {files.length > 0 && (
        <div className={design.upload_layout === "grid" ? "grid grid-cols-1 sm:grid-cols-2 gap-2" : "space-y-2"}>
          {files.map((f) => (
            <div
              key={f.file_id}
              className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs"
            >
              <div className="flex items-center gap-3 min-w-0">
                {f.preview_url && f.mime_type?.startsWith("image/") ? (
                  <img
                    src={f.preview_url}
                    alt={f.original_name}
                    className="w-10 h-10 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                    {f.mime_type?.includes("spreadsheet") || f.original_name.endsWith(".csv") ? (
                      <FileSpreadsheet className="w-5 h-5" />
                    ) : f.mime_type?.includes("pdf") || f.original_name.endsWith(".docx") ? (
                      <FileText className="w-5 h-5" />
                    ) : (
                      <File className="w-5 h-5" />
                    )}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {f.original_name}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span>{formatBytes(f.size_bytes)}</span>
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                      <CheckCircle2 className="w-3 h-3" />
                      {mode === "public" ? "Uploaded securely" : "Ready (preview)"}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {!isMulti && (
                  <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                    title="Replace file"
                    className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => removeFile(f.file_id)}
                  title="Remove file"
                  className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------------- HTML5 Signature & Drawing Canvas ---------------- */
function CanvasPadField({
  field,
  value,
  onChange,
  isDrawing,
  disabled,
  design,
}: {
  field: FormFieldSchema;
  value: any;
  onChange: (val: string) => void;
  isDrawing?: boolean;
  disabled?: boolean;
  design: FieldDesignConfig;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDown, setIsDown] = useState(false);
  const [strokeColor, setStrokeColor] = useState(design.ink_color || "#1e293b");
  const [signMode, setSignMode] = useState<"draw" | "type">(
    field.signature_mode === "type" ? "type" : "draw"
  );
  const [typedName, setTypedName] = useState("");

  useEffect(() => {
    if (design.ink_color) setStrokeColor(design.ink_color);
  }, [design.ink_color]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    if (typeof value === "string" && value.startsWith("data:image/")) {
      const img = new Image();
      img.onload = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);
      };
      img.src = value;
    }
  }, []);

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) * canvasRef.current!.width) / rect.width,
      y: ((e.clientY - rect.top) * canvasRef.current!.height) / rect.height,
    };
  };

  const start = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    const { x, y } = getPos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = isDrawing ? Number(field.pen_size || 3) : Number(design.pen_thickness || 2.2);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    setIsDown(true);
  };

  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDown || disabled) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = getPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const end = () => {
    if (!isDown) return;
    setIsDown(false);
    if (canvasRef.current) {
      onChange(canvasRef.current.toDataURL("image/png"));
    }
  };

  const clear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setTypedName("");
    onChange("");
  };

  const canvasHeight = Number(design.canvas_height || (isDrawing ? 200 : 140));
  const bg = design.canvas_bg_color || "#ffffff";

  return (
    <div
      className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 overflow-hidden"
      style={{
        borderRadius: design.border_radius !== undefined ? `${design.border_radius}px` : undefined,
        borderColor: design.border_color || undefined,
      }}
    >
      <div className="flex items-center justify-between px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60">
        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
          <PenTool className="w-3.5 h-3.5 text-indigo-500" />
          <span>{isDrawing ? "Sketch in the canvas below" : "Sign with your mouse, finger, or keyboard"}</span>
        </div>
        <div className="flex items-center gap-2">
          {!isDrawing && (field.signature_mode || "both") === "both" && (
            <div className="inline-flex rounded-md bg-slate-200/70 dark:bg-slate-800 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setSignMode("draw")}
                className={`px-2 py-0.5 rounded ${signMode === "draw" ? "bg-white dark:bg-slate-900 font-medium" : ""}`}
              >
                Draw
              </button>
              <button
                type="button"
                onClick={() => setSignMode("type")}
                className={`px-2 py-0.5 rounded ${signMode === "type" ? "bg-white dark:bg-slate-900 font-medium" : ""}`}
              >
                Type
              </button>
            </div>
          )}
          {isDrawing && (
            <div className="flex items-center gap-1">
              {["#1e293b", "#4f46e5", "#059669", "#dc2626"].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setStrokeColor(c)}
                  className={`w-4 h-4 rounded-full border ${
                    strokeColor === c ? "ring-2 ring-indigo-500 ring-offset-1" : "border-slate-300"
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={clear}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800"
          >
            <Eraser className="w-3 h-3" /> Clear
          </button>
        </div>
      </div>

      {!isDrawing && signMode === "type" ? (
        <div className="p-4" style={{ backgroundColor: bg }}>
          <input
            type="text"
            value={typedName}
            disabled={disabled}
            onChange={(e) => {
              setTypedName(e.target.value);
              onChange(e.target.value ? `typed:${e.target.value}` : "");
            }}
            placeholder="Type your full signature..."
            className="w-full text-2xl italic font-serif bg-transparent border-b border-slate-300 pb-2 focus:outline-none"
            style={{ color: strokeColor }}
          />
        </div>
      ) : (
        <div className="relative" style={{ backgroundColor: bg }}>
          <canvas
            ref={canvasRef}
            width={600}
            height={canvasHeight}
            onPointerDown={start}
            onPointerMove={move}
            onPointerUp={end}
            onPointerLeave={end}
            className="w-full touch-none cursor-crosshair block"
            style={{
              height: `${canvasHeight}px`,
              backgroundImage:
                isDrawing && design.canvas_grid
                  ? "radial-gradient(#cbd5e1 1px, transparent 1px)"
                  : undefined,
              backgroundSize: isDrawing && design.canvas_grid ? "16px 16px" : undefined,
            }}
          />
          {!isDrawing && design.show_baseline !== false && (
            <div className="pointer-events-none absolute left-6 right-6 bottom-6 border-b border-dashed border-slate-300" />
          )}
        </div>
      )}

      {!isDrawing && field.acknowledgment_text && (
        <div className="px-3 py-1.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 text-[11px] text-slate-500">
          {field.acknowledgment_text}
        </div>
      )}
    </div>
  );
}

/* ---------------- Main Unified 72-Field Renderer ---------------- */
export function FieldRenderer({
  field,
  value,
  onChange,
  error,
  mode = "public",
  formSlug,
  accentColor = "#4f46e5",
  inputRadius = "0.625rem",
  disabled = false,
  allAnswers = {},
  formTheme,
  viewport = "desktop",
}: FieldRendererProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [locLoading, setLocLoading] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState("");
  const [revealCode, setRevealCode] = useState(false);
  const [otherText, setOtherText] = useState("");
  const [phoneCode, setPhoneCode] = useState(
    field.default_country === "US"
      ? "+1"
      : field.default_country === "GB"
      ? "+44"
      : field.default_country === "SG"
      ? "+65"
      : field.default_country === "AE"
      ? "+971"
      : "+91"
  );

  const spec = useMemo(() => getFieldSpec(field.type), [field.type]);
  const effectiveTheme: GlobalFormTheme = formTheme || { accent: accentColor, radius: inputRadius };
  const design = useMemo(
    () => resolveFieldDesign(field, effectiveTheme, spec.defaultDesign, viewport),
    [field, effectiveTheme, spec.defaultDesign, viewport]
  );

  const resolvedAccent = design.focus_ring_color || design.selected_color || effectiveTheme.accent || accentColor;
  const resolvedRadius =
    design.border_radius !== undefined ? `${design.border_radius}px` : inputRadius;
  const inputHeightClass =
    design.input_height === "sm"
      ? "py-1.5 text-xs"
      : design.input_height === "lg"
      ? "py-3.5 text-base"
      : "py-2.5 text-sm";

  const inputVariantClass =
    design.input_style === "underline"
      ? "bg-transparent border-0 border-b-2 rounded-none px-1"
      : design.input_style === "filled"
      ? "bg-slate-100/90 dark:bg-slate-800/80 border border-transparent focus:bg-white dark:focus:bg-slate-900 px-3.5"
      : "bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3.5";

  const baseInputClass = `w-full ${inputHeightClass} ${inputVariantClass} text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition`;

  const inputInlineStyle: React.CSSProperties = {
    borderRadius: design.input_style === "underline" ? "0px" : resolvedRadius,
    borderColor: design.border_color || undefined,
    borderWidth:
      design.border_width !== undefined && design.input_style !== "underline"
        ? `${design.border_width}px`
        : undefined,
    backgroundColor: design.background_color || undefined,
    color: design.input_text_color || undefined,
    fontFamily: design.font_family || undefined,
    fontSize: design.font_size ? `${design.font_size}px` : undefined,
    boxShadow: getShadowCss(design.shadow),
    textAlign: (design.numeric_align || design.text_align) as any,
  };

  const containerStyle: React.CSSProperties = {
    fontFamily: design.font_family || undefined,
    padding: design.padding ? `${design.padding}px` : undefined,
    textAlign: design.alignment || undefined,
  };

  const isDisabled = disabled || Boolean(field.read_only);

  // 1. Content & Layout Blocks (non-input)
  if (field.type === "heading") {
    const level = field.heading_level || "h2";
    const sizeCls =
      level === "h1"
        ? "text-2xl font-bold"
        : level === "h3"
        ? "text-base font-semibold"
        : level === "h4"
        ? "text-sm font-semibold"
        : "text-lg font-semibold";
    return (
      <div style={containerStyle}>
        <h3
          className={`${sizeCls} text-slate-900 dark:text-white tracking-tight`}
          style={{
            color: design.text_color || design.label_color || undefined,
            textAlign: design.text_align || undefined,
            fontSize: design.font_size && design.font_size !== 14 ? `${design.font_size}px` : undefined,
          }}
        >
          {field.label || "Section Heading"}
        </h3>
      </div>
    );
  }
  if (field.type === "paragraph") {
    return (
      <p
        className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed"
        style={{
          ...containerStyle,
          color: design.text_color || undefined,
          textAlign: design.text_align || undefined,
          fontSize: design.font_size ? `${design.font_size}px` : undefined,
        }}
      >
        {field.content || field.description || field.label}
      </p>
    );
  }
  if (field.type === "divider") {
    const lineStyle = design.line_style || "solid";
    const thickness = Number(design.line_thickness || 1);
    const widthPct = Number(design.divider_width || 100);
    const vSpace = Number(design.vertical_spacing || 12);
    return (
      <div
        className="flex items-center justify-center gap-3 mx-auto"
        style={{ width: `${widthPct}%`, paddingTop: `${vSpace}px`, paddingBottom: `${vSpace}px` }}
      >
        <div
          className="flex-1"
          style={{
            borderTopWidth: `${thickness}px`,
            borderTopStyle: lineStyle as any,
            borderTopColor: design.line_color || "#e2e8f0",
          }}
        />
        {field.divider_label && (
          <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider shrink-0">
            {field.divider_label}
          </span>
        )}
        {field.divider_label && (
          <div
            className="flex-1"
            style={{
              borderTopWidth: `${thickness}px`,
              borderTopStyle: lineStyle as any,
              borderTopColor: design.line_color || "#e2e8f0",
            }}
          />
        )}
      </div>
    );
  }
  if (field.type === "section") {
    return (
      <div
        className="pt-3 pb-2 border-b border-slate-200 dark:border-slate-800 rounded-xl"
        style={{
          backgroundColor: design.container_bg || undefined,
          padding: design.padding ? `${design.padding}px` : undefined,
        }}
      >
        <div
          className="text-base font-semibold text-slate-900 dark:text-white"
          style={{ color: design.heading_color || undefined }}
        >
          {field.label}
        </div>
        {field.description && <p className="text-xs text-slate-500 mt-0.5">{field.description}</p>}
      </div>
    );
  }
  if (field.type === "callout") {
    const tone = field.callout_type || "info";
    const toneCls =
      tone === "success"
        ? "bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/50 text-emerald-950 dark:text-emerald-100"
        : tone === "warning"
        ? "bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/50 text-amber-950 dark:text-amber-100"
        : tone === "neutral"
        ? "bg-slate-100/80 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
        : "bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-200/70 dark:border-indigo-900/50 text-indigo-950 dark:text-indigo-100";
    return (
      <div
        className={`flex items-start gap-3 p-4 rounded-xl border text-sm ${toneCls}`}
        style={{
          backgroundColor: design.background_color || undefined,
          borderColor: design.border_color || undefined,
          borderRadius: resolvedRadius,
          padding: design.padding ? `${design.padding}px` : undefined,
        }}
      >
        <Info className="w-4 h-4 shrink-0 mt-0.5 opacity-80" />
        <div className="space-y-1">
          <div className="font-medium">{field.label}</div>
          {field.description && <div className="text-xs opacity-80">{field.description}</div>}
          {field.action_label && field.action_url && /^https?:\/\//i.test(field.action_url) && (
            <a
              href={field.action_url}
              target="_blank"
              rel="noreferrer"
              className="inline-block text-xs font-semibold underline mt-1"
            >
              {field.action_label} →
            </a>
          )}
        </div>
      </div>
    );
  }
  if (field.type === "image_block") {
    const aspect =
      design.image_aspect_ratio === "4/3"
        ? "aspect-[4/3]"
        : design.image_aspect_ratio === "1/1"
        ? "aspect-square"
        : design.image_aspect_ratio === "auto"
        ? ""
        : "aspect-video";
    return (
      <figure
        className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900"
        style={{ borderRadius: resolvedRadius }}
      >
        {field.url ? (
          <img
            src={field.url}
            alt={field.alt_text || field.label}
            className={`w-full max-h-72 ${aspect} ${
              design.object_fit === "contain" ? "object-contain" : "object-cover"
            }`}
          />
        ) : (
          <div className="h-32 flex flex-col items-center justify-center text-slate-400 text-xs gap-1.5">
            <FileImage className="w-6 h-6" />
            <span>{field.label || "Image Block"} (set Image URL in Properties)</span>
          </div>
        )}
        {field.caption && (
          <figcaption className="px-3 py-1.5 text-xs text-slate-500 text-center">{field.caption}</figcaption>
        )}
      </figure>
    );
  }
  if (field.type === "video_embed") {
    const safeEmbed = getSafeEmbedUrl(field.url, field.privacy_enhanced !== false);
    return (
      <div
        className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 text-slate-300"
        style={{ borderRadius: resolvedRadius }}
      >
        {safeEmbed ? (
          <div className={design.video_aspect_ratio === "4/3" ? "aspect-[4/3]" : "aspect-video"}>
            <iframe
              src={safeEmbed}
              title={field.label || "Embedded video"}
              className="w-full h-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        ) : (
          <div className="p-6 flex flex-col items-center justify-center gap-2 text-xs">
            <FileVideo className="w-6 h-6 text-indigo-400" />
            <span className="font-medium text-white">{field.label || "Video Embed"}</span>
            <span className="text-slate-400">
              {field.url
                ? "Only approved YouTube, Vimeo, or Loom URLs are rendered"
                : "Configure a YouTube, Vimeo, or Loom URL in Properties"}
            </span>
          </div>
        )}
      </div>
    );
  }
  if (field.type === "sanitized_html") {
    const safeHtml = stripUnsafeHtml(field.content || field.description || "Custom formatted content block");
    return (
      <div
        className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-sm text-slate-700 dark:text-slate-300 prose prose-sm dark:prose-invert max-w-none"
        style={{
          backgroundColor: design.background_color || undefined,
          borderRadius: resolvedRadius,
          padding: design.padding ? `${design.padding}px` : undefined,
        }}
        dangerouslySetInnerHTML={{ __html: safeHtml }}
      />
    );
  }
  if (field.type === "progress_indicator") {
    const steps: string[] = Array.isArray(field.step_labels) && field.step_labels.length
      ? field.step_labels
      : ["Step 1", "Step 2", "Step 3"];
    const pct = 50;
    const activeCol = design.active_color || resolvedAccent;
    const trackCol = design.inactive_color || "#e2e8f0";
    if (design.progress_style === "steps") {
      return (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            {steps.map((st, idx) => (
              <div key={st + idx} className="flex-1 flex flex-col items-center gap-1">
                <div
                  className="w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center"
                  style={{
                    backgroundColor: idx === 0 ? activeCol : trackCol,
                    color: idx === 0 ? "#ffffff" : "#475569",
                  }}
                >
                  {idx + 1}
                </div>
                <span className="text-[11px] text-slate-500 truncate max-w-full">{st}</span>
              </div>
            ))}
          </div>
        </div>
      );
    }
    if (design.progress_style === "circular") {
      return (
        <div className="flex items-center gap-3">
          <div
            className="w-12 h-12 rounded-full flex items-center justify-center text-xs font-bold border-4"
            style={{ borderColor: activeCol, color: activeCol }}
          >
            {pct}%
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              {field.label || "Form Progress"}
            </div>
            <div className="text-[11px] text-slate-500">{field.completion_message || "Keep going"}</div>
          </div>
        </div>
      );
    }
    return (
      <div className="space-y-1.5">
        <div className="flex justify-between text-xs text-slate-500">
          <span>{field.label || "Form Progress"}</span>
          {field.show_percentage !== false && <span>{pct}%</span>}
        </div>
        <div
          className="rounded-full overflow-hidden"
          style={{
            height: `${Number(design.track_thickness || 8)}px`,
            backgroundColor: trackCol,
          }}
        >
          <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: activeCol }} />
        </div>
      </div>
    );
  }
  if (field.type === "hidden") {
    if (mode === "public") return null;
    return (
      <div className="px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500 flex items-center justify-between">
        <span>Hidden field: {field.label}</span>
        <span className="font-mono text-[11px]">
          {field.url_param ? `?${field.url_param}=` : field.default_value || "not visible to respondents"}
        </span>
      </div>
    );
  }

  // Wrapper for all input / interactive fields
  const renderInput = () => {
    // 2. Real File / Document / Media Uploads
    if (UPLOAD_TYPES.has(field.type)) {
      return (
        <FileUploadField
          field={field}
          value={value}
          onChange={onChange}
          mode={mode}
          formSlug={formSlug}
          accentColor={resolvedAccent}
          disabled={isDisabled}
          design={design}
        />
      );
    }

    // 3. Signature & Drawing
    if (field.type === "signature" || field.type === "drawing") {
      return (
        <CanvasPadField
          field={field}
          value={value}
          onChange={onChange}
          isDrawing={field.type === "drawing"}
          disabled={isDisabled}
          design={design}
        />
      );
    }

    // 4. Calculated & Formula (live safe AST preview)
    if (field.type === "calculated" || field.type === "formula") {
      const liveCalc = field.formula ? safePreviewFormula(field.formula, allAnswers) : { value: null };
      const displayVal =
        value !== undefined && value !== ""
          ? String(value)
          : liveCalc.value !== null
          ? `${design.prefix || ""}${liveCalc.value.toFixed(Number(field.decimal_precision ?? 2))}${design.suffix || ""}`
          : field.empty_value_handling === "zero"
          ? `${design.prefix || ""}0${design.suffix || ""}`
          : "—";
      const cardCls =
        design.result_card_style === "plain"
          ? "px-1 py-1.5"
          : design.result_card_style === "bordered"
          ? "px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
          : "px-3.5 py-2.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900/50";
      return (
        <div
          className={`flex items-center justify-between text-sm ${cardCls}`}
          style={{
            backgroundColor: design.result_bg_color || undefined,
            borderRadius: resolvedRadius,
          }}
        >
          <div className="flex items-center gap-2 text-indigo-700 dark:text-indigo-300">
            <Calculator className="w-4 h-4 shrink-0" />
            {(mode !== "public" || field.show_formula_in_editor) && (
              <span className="font-mono text-xs truncate">{field.formula || "Auto-computed on submit"}</span>
            )}
          </div>
          <span className="font-semibold text-indigo-900 dark:text-indigo-100 font-mono">{displayVal}</span>
        </div>
      );
    }

    if (field.type === "unique_id") {
      if (mode === "public" && design.editor_only) return null;
      const sample = value || `${field.prefix || "ANV"}-${"X".repeat(Number(field.id_length || 8))}`;
      return (
        <div
          className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-600 dark:text-slate-300"
          style={{ borderRadius: resolvedRadius }}
        >
          <span>{sample}</span>
          {design.show_copy_button && (
            <button
              type="button"
              onClick={() => navigator.clipboard?.writeText(String(sample))}
              className="p-1 text-slate-400 hover:text-indigo-600"
              title="Copy ID"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      );
    }

    // 5. Text & Contact
    if (field.type === "short_text") {
      const textVal = String(value ?? "");
      const maxLen = field.max_length ? Number(field.max_length) : undefined;
      const transform = (s: string) => {
        if (field.text_transform === "uppercase") return s.toUpperCase();
        if (field.text_transform === "lowercase") return s.toLowerCase();
        return s;
      };
      return (
        <div className="space-y-1">
          <div className="flex items-center">
            {design.prefix && (
              <span className="px-2.5 py-2 text-xs font-medium text-slate-500 bg-slate-100 dark:bg-slate-800 border border-r-0 border-slate-300 dark:border-slate-700 rounded-l-lg">
                {design.prefix}
              </span>
            )}
            <input
              type="text"
              value={textVal}
              maxLength={maxLen}
              autoComplete={field.autocomplete || "off"}
              onChange={(e) => onChange(transform(e.target.value))}
              placeholder={field.placeholder || `Enter ${field.label?.toLowerCase() || "text"}...`}
              disabled={isDisabled}
              className={baseInputClass}
              style={inputInlineStyle}
            />
            {design.suffix && (
              <span className="px-2.5 py-2 text-xs font-medium text-slate-500 bg-slate-100 dark:bg-slate-800 border border-l-0 border-slate-300 dark:border-slate-700 rounded-r-lg">
                {design.suffix}
              </span>
            )}
          </div>
          {field.show_char_counter && (
            <div className="text-[11px] text-slate-400 text-right font-mono">
              {textVal.length}
              {maxLen ? ` / ${maxLen}` : " chars"}
            </div>
          )}
        </div>
      );
    }

    if (field.type === "long_text") {
      const textVal = String(value ?? "");
      const words = textVal.trim() ? textVal.trim().split(/\s+/).length : 0;
      return (
        <div className="space-y-1">
          <textarea
            rows={Number(field.rows || 4)}
            maxLength={field.max_length ? Number(field.max_length) : undefined}
            value={textVal}
            onChange={(e) => onChange(e.target.value)}
            placeholder={field.placeholder || "Write your response..."}
            disabled={isDisabled}
            className={baseInputClass}
            style={{
              ...inputInlineStyle,
              resize: (design.resize_behavior as any) || "vertical",
              minHeight: design.textarea_height ? `${design.textarea_height}px` : undefined,
            }}
          />
          {(field.show_char_counter || field.show_word_counter) && (
            <div className="flex justify-end gap-2 text-[11px] text-slate-400 font-mono">
              {field.show_word_counter && <span>{words} words</span>}
              {field.show_char_counter && (
                <span>
                  {textVal.length}
                  {field.max_length ? ` / ${field.max_length}` : " chars"}
                </span>
              )}
            </div>
          )}
        </div>
      );
    }
    if (field.type === "rich_text") {
      const allowed: string[] = Array.isArray(field.allowed_formats)
        ? field.allowed_formats
        : ["bold", "italic", "lists"];
      const toolbar = (
        <div
          className="flex items-center gap-1 px-2.5 py-1.5 border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 text-xs"
          style={{ backgroundColor: design.toolbar_bg || undefined }}
        >
          {allowed.includes("bold") && (
            <button
              type="button"
              onClick={() => onChange(`${String(value || "")}**bold**`)}
              className="px-2 py-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 font-bold"
            >
              B
            </button>
          )}
          {allowed.includes("italic") && (
            <button
              type="button"
              onClick={() => onChange(`${String(value || "")}_italic_`)}
              className="px-2 py-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 italic"
            >
              I
            </button>
          )}
          {allowed.includes("lists") && (
            <button
              type="button"
              onClick={() => onChange(`${String(value || "")}\n- item`)}
              className="px-2 py-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800"
            >
              List
            </button>
          )}
          {allowed.includes("headings") && (
            <button
              type="button"
              onClick={() => onChange(`${String(value || "")}\n## Heading`)}
              className="px-2 py-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800"
            >
              H2
            </button>
          )}
        </div>
      );
      return (
        <div
          className="rounded-xl border border-slate-300 dark:border-slate-700 overflow-hidden bg-white dark:bg-slate-900"
          style={{ borderRadius: resolvedRadius }}
        >
          {design.toolbar_position !== "bottom" && <div className="border-b border-slate-200 dark:border-slate-800">{toolbar}</div>}
          <textarea
            rows={4}
            value={value ?? ""}
            onChange={(e) => onChange(e.target.value)}
            placeholder={field.placeholder || "Write formatted text..."}
            disabled={isDisabled}
            style={{ minHeight: design.editor_height ? `${design.editor_height}px` : undefined }}
            className="w-full px-3.5 py-2.5 text-sm bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none"
          />
          {design.toolbar_position === "bottom" && <div className="border-t border-slate-200 dark:border-slate-800">{toolbar}</div>}
        </div>
      );
    }
    if (field.type === "email") {
      return (
        <div
          className={
            field.require_confirmation && design.confirmation_layout === "side_by_side"
              ? "grid grid-cols-1 sm:grid-cols-2 gap-2"
              : "space-y-2"
          }
        >
          <div className="relative">
            {design.show_email_icon !== false && (
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            )}
            <input
              type="email"
              value={value ?? ""}
              onChange={(e) =>
                onChange(field.normalize_lowercase ? e.target.value.toLowerCase() : e.target.value)
              }
              placeholder={field.placeholder || "name@company.com"}
              disabled={isDisabled}
              className={`${baseInputClass} ${design.show_email_icon !== false ? "pl-10" : ""}`}
              style={inputInlineStyle}
            />
          </div>
          {field.require_confirmation && (
            <input
              type="email"
              value={confirmEmail}
              onChange={(e) => setConfirmEmail(e.target.value)}
              placeholder="Confirm email address"
              disabled={isDisabled}
              className={baseInputClass}
              style={inputInlineStyle}
            />
          )}
        </div>
      );
    }
    if (field.type === "phone") {
      return (
        <div className={`flex items-center ${design.country_code_layout === "separated" ? "gap-2" : ""}`}>
          {field.show_country_selector !== false && (
            <select
              value={phoneCode}
              onChange={(e) => setPhoneCode(e.target.value)}
              disabled={isDisabled}
              className={`px-2.5 py-2.5 text-xs font-medium bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 ${
                design.country_code_layout === "separated" ? "rounded-lg" : "rounded-l-lg border-r-0"
              }`}
            >
              <option value="+91">{design.show_flag !== false ? "🇮🇳 " : ""}+91</option>
              <option value="+1">{design.show_flag !== false ? "🇺🇸 " : ""}+1</option>
              <option value="+44">{design.show_flag !== false ? "🇬🇧 " : ""}+44</option>
              <option value="+65">{design.show_flag !== false ? "🇸🇬 " : ""}+65</option>
              <option value="+971">{design.show_flag !== false ? "🇦🇪 " : ""}+971</option>
            </select>
          )}
          <div className="relative flex-1">
            <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="tel"
              value={value ?? ""}
              onChange={(e) => onChange(e.target.value)}
              placeholder={field.placeholder || "+91 98765 43210"}
              disabled={isDisabled}
              className={`${baseInputClass} pl-10`}
              style={inputInlineStyle}
            />
          </div>
        </div>
      );
    }
    if (field.type === "url") {
      return (
        <div className="relative flex items-center">
          {design.show_protocol_prefix && (
            <span className="px-2.5 py-2.5 text-xs font-mono text-slate-500 bg-slate-100 dark:bg-slate-800 border border-r-0 border-slate-300 dark:border-slate-700 rounded-l-lg">
              https://
            </span>
          )}
          <div className="relative flex-1">
            {design.show_link_icon !== false && (
              <Link2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            )}
            <input
              type="url"
              value={value ?? ""}
              onChange={(e) => onChange(e.target.value)}
              placeholder={field.placeholder || "https://example.org"}
              disabled={isDisabled}
              className={`${baseInputClass} ${design.show_link_icon !== false ? "pl-10" : ""}`}
              style={inputInlineStyle}
            />
          </div>
        </div>
      );
    }
    if (field.type === "masked_code") {
      const codeStr = String(value ?? "");
      const masked = Boolean(field.mask_characters) && !revealCode;
      return (
        <div className="relative">
          <input
            type={masked ? "password" : "text"}
            value={codeStr}
            maxLength={field.code_length ? Number(field.code_length) + 4 : undefined}
            onChange={(e) => {
              const raw = e.target.value.toUpperCase();
              onChange(field.code_mode === "numeric" ? raw.replace(/[^0-9-]/g, "") : raw);
            }}
            placeholder={field.placeholder || field.input_mask || "XXXX-XXXX"}
            disabled={isDisabled}
            className={`${baseInputClass} font-mono tracking-wider pr-10`}
            style={inputInlineStyle}
          />
          {field.mask_characters && field.allow_reveal !== false && (
            <button
              type="button"
              onClick={() => setRevealCode((r) => !r)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              {revealCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          )}
        </div>
      );
    }

    // 6. Numeric
    if (field.type === "currency") {
      const symbol =
        field.currency === "USD" ? "$" : field.currency === "EUR" ? "€" : field.currency === "GBP" ? "£" : "₹";
      const isSuffix = design.currency_symbol_position === "suffix";
      return (
        <div className="relative">
          {!isSuffix && (
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500">
              {symbol}
            </span>
          )}
          <input
            type="number"
            step={field.decimal_precision === 0 ? "1" : "0.01"}
            min={field.min}
            max={field.max}
            value={value ?? ""}
            onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))}
            placeholder={field.placeholder || "0.00"}
            disabled={isDisabled}
            className={`${baseInputClass} ${isSuffix ? "pr-9" : "pl-9"}`}
            style={inputInlineStyle}
          />
          {isSuffix && (
            <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500">
              {symbol}
            </span>
          )}
        </div>
      );
    }
    if (field.type === "percentage") {
      const numVal = Number(value ?? 0);
      const min = field.min ?? 0;
      const max = field.max ?? 100;
      const pctBar = Math.max(0, Math.min(100, ((numVal - min) / Math.max(1, max - min)) * 100));
      return (
        <div className="space-y-2">
          {design.display_mode === "slider" ? (
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={min}
                max={max}
                step={field.step ?? 1}
                value={numVal}
                disabled={isDisabled}
                onChange={(e) => onChange(Number(e.target.value))}
                className="flex-1 accent-indigo-600"
              />
              <span className="text-sm font-mono font-semibold text-indigo-600 w-12 text-right">
                {numVal}%
              </span>
            </div>
          ) : (
            <div className="relative">
              <input
                type="number"
                min={min}
                max={max}
                value={value ?? ""}
                onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))}
                placeholder={field.placeholder || "0"}
                disabled={isDisabled}
                className={`${baseInputClass} pr-9`}
                style={inputInlineStyle}
              />
              <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500">
                %
              </span>
            </div>
          )}
          {design.show_visual_bar && (
            <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${pctBar}%`, backgroundColor: resolvedAccent }}
              />
            </div>
          )}
        </div>
      );
    }
    if (field.type === "quantity") {
      const min = field.min ?? 0;
      const max = field.max ?? 100;
      const step = Number(field.step || 1);
      const cur = Number(value ?? min);
      const isFilled = design.button_style === "filled";
      return (
        <div
          className={`inline-flex items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden ${
            design.orientation === "vertical" ? "flex-col" : ""
          }`}
          style={{ borderRadius: resolvedRadius }}
        >
          <button
            type="button"
            disabled={isDisabled || cur <= min}
            onClick={() => onChange(Math.max(min, cur - step))}
            className={`px-3 py-2 disabled:opacity-40 transition ${
              isFilled
                ? "bg-indigo-600 text-white hover:bg-indigo-700"
                : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            <Minus className="w-4 h-4" />
          </button>
          <input
            type="number"
            value={cur}
            min={min}
            max={max}
            onChange={(e) => onChange(Number(e.target.value))}
            className="w-16 text-center text-sm font-semibold bg-transparent text-slate-900 dark:text-white focus:outline-none py-1.5"
          />
          <button
            type="button"
            disabled={isDisabled || cur >= max}
            onClick={() => onChange(Math.min(max, cur + step))}
            className={`px-3 py-2 disabled:opacity-40 transition ${
              isFilled
                ? "bg-indigo-600 text-white hover:bg-indigo-700"
                : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      );
    }
    if (field.type === "number" || field.type === "decimal") {
      return (
        <div className="flex items-center gap-1.5">
          <input
            type="number"
            step={field.type === "decimal" ? field.step || "0.01" : field.step || "1"}
            min={field.allow_negative === false ? Math.max(0, field.min ?? 0) : field.min}
            max={field.max}
            value={value ?? ""}
            onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))}
            placeholder={field.placeholder || "Enter a number"}
            disabled={isDisabled}
            className={baseInputClass}
            style={inputInlineStyle}
          />
          {design.unit_suffix && (
            <span className="text-xs font-medium text-slate-500 shrink-0">{design.unit_suffix}</span>
          )}
        </div>
      );
    }

    // 7. Choice & Assessment
    if (
      field.type === "single_choice" ||
      field.type === "quiz_question" ||
      field.type === "scored_question"
    ) {
      const opts = field.options?.length ? field.options : ["Option A", "Option B"];
      const isHorizontal = design.orientation === "horizontal";
      return (
        <div className="space-y-2">
          <div
            className={isHorizontal ? "flex flex-wrap gap-2" : "flex flex-col"}
            style={{ gap: design.option_spacing ? `${design.option_spacing}px` : "8px" }}
          >
            {opts.map((opt) => {
              const active = value === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => onChange(opt)}
                  className={`flex items-center justify-between px-3.5 py-2.5 border text-left text-sm transition ${
                    isHorizontal ? "flex-1 min-w-[120px]" : "w-full"
                  } ${
                    design.choice_style === "radio"
                      ? "border-transparent bg-transparent px-1 py-1"
                      : active
                      ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-950 dark:text-indigo-100 font-medium"
                      : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700 text-slate-700 dark:text-slate-200"
                  }`}
                  style={{
                    borderRadius: resolvedRadius,
                    borderColor: active && design.choice_style !== "radio" ? resolvedAccent : undefined,
                  }}
                >
                  <span className="flex items-center gap-2.5">
                    <span
                      className="w-4 h-4 rounded-full border flex items-center justify-center shrink-0"
                      style={{
                        borderColor: active ? resolvedAccent : "#cbd5e1",
                        backgroundColor: active ? resolvedAccent : "transparent",
                      }}
                    >
                      {active && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </span>
                    {opt}
                  </span>
                  {mode !== "public" && field.correct_answer === opt && (
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                      Correct ({field.points || 1} pts)
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {field.allow_other && (
            <input
              type="text"
              value={otherText}
              onChange={(e) => {
                setOtherText(e.target.value);
                onChange(e.target.value);
              }}
              placeholder="Other (specify)..."
              disabled={isDisabled}
              className={baseInputClass}
              style={inputInlineStyle}
            />
          )}
        </div>
      );
    }

    if (field.type === "multiple_choice") {
      const opts = field.options?.length ? field.options : ["Option A", "Option B"];
      const arr: string[] = Array.isArray(value) ? value : [];
      const cols = Number(design.columns || 1);
      const gridCls =
        cols === 3 ? "grid grid-cols-1 sm:grid-cols-3 gap-2" : cols === 2 ? "grid grid-cols-1 sm:grid-cols-2 gap-2" : "space-y-2";
      return (
        <div className="space-y-2">
          {field.allow_select_all && (
            <button
              type="button"
              onClick={() => onChange(arr.length === opts.length ? [] : [...opts])}
              className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              {arr.length === opts.length ? "Clear all" : "Select all"}
            </button>
          )}
          <div className={gridCls}>
            {opts.map((opt) => {
              const checked = arr.includes(opt);
              return (
                <button
                  key={opt}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => {
                    onChange(checked ? arr.filter((x) => x !== opt) : [...arr, opt]);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 border text-left text-sm transition ${
                    checked
                      ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-950 dark:text-indigo-100 font-medium"
                      : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700 text-slate-700 dark:text-slate-200"
                  }`}
                  style={{
                    borderRadius: resolvedRadius,
                    borderColor: checked ? resolvedAccent : undefined,
                  }}
                >
                  <span
                    className="w-4 h-4 rounded border flex items-center justify-center shrink-0"
                    style={{
                      borderColor: checked ? resolvedAccent : "#cbd5e1",
                      backgroundColor: checked ? resolvedAccent : "transparent",
                      color: "#ffffff",
                    }}
                  >
                    {checked && <Check className="w-3 h-3" />}
                  </span>
                  {opt}
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    if (
      field.type === "dropdown" ||
      field.type === "dynamic_dropdown" ||
      field.type === "dependent_dropdown" ||
      field.type === "country" ||
      field.type === "relational_record"
    ) {
      const defaultCountries = ["India", "United States", "United Kingdom", "Singapore", "Germany", "Canada", "Australia"];
      const opts = field.options?.length
        ? field.options
        : field.type === "country"
        ? defaultCountries
        : field.type === "relational_record"
        ? ["Record #101 — Acme Corp", "Record #102 — Horizon Labs"]
        : ["Choice 1", "Choice 2"];
      return (
        <div className="relative">
          {field.type === "relational_record" && (
            <Database className="w-4 h-4 text-indigo-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          )}
          {field.type === "country" && design.show_flag !== false && (
            <Globe className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          )}
          <select
            value={value ?? ""}
            onChange={(e) => onChange(e.target.value)}
            disabled={isDisabled}
            className={`${baseInputClass} ${
              field.type === "relational_record" || (field.type === "country" && design.show_flag !== false)
                ? "pl-10"
                : ""
            }`}
            style={inputInlineStyle}
          >
            <option value="">{field.placeholder || "Select an option..."}</option>
            {opts.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>
      );
    }

    if (field.type === "searchable_dropdown") {
      const opts = field.options?.length ? field.options : ["Bengaluru", "Mysuru", "Mumbai", "Delhi"];
      const filtered = opts.filter((o) =>
        field.match_mode === "exact"
          ? o.toLowerCase().startsWith(searchQuery.toLowerCase())
          : o.toLowerCase().includes(searchQuery.toLowerCase())
      );
      return (
        <div className="space-y-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search options..."
              className={`${baseInputClass} pl-10`}
              style={inputInlineStyle}
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {filtered.length ? (
              filtered.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => onChange(opt)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                    value === opt
                      ? "bg-indigo-600 text-white border-indigo-600"
                      : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-indigo-400"
                  }`}
                >
                  {opt}
                </button>
              ))
            ) : (
              <span className="text-xs text-slate-400">{field.empty_message || "No matching options"}</span>
            )}
          </div>
        </div>
      );
    }

    if (field.type === "image_choice" || field.type === "product_choice") {
      const opts = field.options?.length ? field.options : ["Option A", "Option B"];
      const gridCols =
        design.card_layout === "list"
          ? "grid-cols-1"
          : Number(design.grid_columns) === 4
          ? "grid-cols-2 sm:grid-cols-4"
          : Number(design.grid_columns) === 3
          ? "grid-cols-2 sm:grid-cols-3"
          : "grid-cols-2";
      return (
        <div className={`grid ${gridCols} gap-3`}>
          {opts.map((opt, idx) => {
            const active = value === opt;
            return (
              <button
                key={opt}
                type="button"
                disabled={isDisabled}
                onClick={() => onChange(opt)}
                className={`p-3 rounded-xl border text-left transition ${
                  active
                    ? "border-indigo-600 ring-2 ring-indigo-500/20 bg-indigo-50/50 dark:bg-indigo-950/30"
                    : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300"
                }`}
                style={{
                  borderRadius: resolvedRadius,
                  borderColor: active ? resolvedAccent : undefined,
                }}
              >
                <div className="h-20 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 mb-2">
                  {field.type === "product_choice" ? (
                    <CreditCard className="w-6 h-6 text-indigo-500" />
                  ) : (
                    <FileImage className="w-6 h-6 text-indigo-500" />
                  )}
                </div>
                <div className="text-sm font-medium text-slate-900 dark:text-white truncate">{opt}</div>
                {field.type === "product_choice" && (
                  <div className="text-xs text-slate-500 mt-0.5">
                    {field.currency || "INR"} · Tier {idx + 1}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      );
    }

    // 8. Scales & Matrix
    if (field.type === "slider") {
      const min = field.min ?? 0;
      const max = field.max ?? 100;
      const cur = value ?? Math.round((min + max) / 2);
      return (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>{min}</span>
            {field.show_value_badge !== false && (
              <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-semibold text-sm">
                {cur}
              </span>
            )}
            <span>{max}</span>
          </div>
          <input
            type="range"
            min={min}
            max={max}
            step={field.step ?? 1}
            value={cur}
            disabled={isDisabled}
            onChange={(e) => onChange(Number(e.target.value))}
            className="w-full cursor-pointer"
            style={{ accentColor: design.active_track_color || resolvedAccent }}
          />
        </div>
      );
    }

    if (field.type === "star_rating") {
      const max = field.max || 5;
      const cur = Number(value || 0);
      const starSize = Number(design.star_size || 28);
      const filledCol = design.filled_color || "#f59e0b";
      const emptyCol = design.empty_color || "#cbd5e1";
      return (
        <div className="flex items-center flex-wrap" style={{ gap: `${Number(design.star_spacing || 6)}px` }}>
          {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              type="button"
              disabled={isDisabled}
              onClick={() => onChange(field.allow_clear && cur === n ? 0 : n)}
              className="p-0.5 transition-transform hover:scale-110"
              aria-label={`Rate ${n} out of ${max}`}
            >
              <Star
                style={{
                  width: `${starSize}px`,
                  height: `${starSize}px`,
                  color: n <= cur ? filledCol : emptyCol,
                  fill: n <= cur ? filledCol : "none",
                }}
              />
            </button>
          ))}
          {cur > 0 && (
            <span className="ml-2 text-xs font-medium text-slate-500">
              {cur} / {max}
            </span>
          )}
        </div>
      );
    }

    if (field.type === "emoji_rating") {
      const emojis = [
        { score: 1, icon: "😞", label: "Very dissatisfied" },
        { score: 2, icon: "😕", label: "Dissatisfied" },
        { score: 3, icon: "😐", label: "Neutral" },
        { score: 4, icon: "🙂", label: "Satisfied" },
        { score: 5, icon: "🤩", label: "Delighted" },
      ];
      return (
        <div className="flex items-center gap-2 flex-wrap">
          {emojis.map((em) => {
            const active = Number(value) === em.score;
            return (
              <button
                key={em.score}
                type="button"
                disabled={isDisabled}
                onClick={() => onChange(em.score)}
                className={`flex flex-col items-center px-3 py-2 rounded-xl border transition ${
                  design.hover_animation !== false ? "hover:scale-105" : ""
                } ${
                  active
                    ? "border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 scale-105"
                    : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300"
                }`}
                style={{
                  backgroundColor: active && design.selected_bg_color ? design.selected_bg_color : undefined,
                }}
              >
                <span style={{ fontSize: `${Number(design.emoji_size || 28)}px`, lineHeight: 1.1 }}>{em.icon}</span>
                {field.show_labels !== false && (
                  <span className="text-[11px] text-slate-500 mt-0.5">{em.label}</span>
                )}
              </button>
            );
          })}
        </div>
      );
    }

    if (field.type === "rating" || field.type === "opinion_scale" || field.type === "nps") {
      const min = field.type === "nps" ? 0 : field.min ?? 1;
      const max = field.type === "nps" ? 10 : field.type === "opinion_scale" ? field.max ?? 7 : field.max ?? 5;
      const items = Array.from({ length: max - min + 1 }, (_, i) => min + i);
      const shapeCls =
        design.button_shape === "circle"
          ? "rounded-full"
          : design.button_shape === "square"
          ? "rounded-none"
          : "rounded-lg";
      const numVal = value !== "" && value !== undefined ? Number(value) : null;
      const npsClass =
        numVal === null ? null : numVal >= 9 ? "Promoter" : numVal >= 7 ? "Passive" : "Detractor";
      return (
        <div className="space-y-1.5">
          <div className="flex flex-wrap gap-1.5">
            {items.map((n) => {
              const active = numVal === n;
              const npsBg =
                field.type === "nps" && design.use_color_gradient && active
                  ? n >= 9
                    ? "#059669"
                    : n >= 7
                    ? "#d97706"
                    : "#dc2626"
                  : resolvedAccent;
              return (
                <button
                  key={n}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => onChange(n)}
                  className={`min-w-10 h-10 px-2.5 ${shapeCls} text-sm font-semibold border transition ${
                    active
                      ? "text-white shadow-xs"
                      : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-400"
                  }`}
                  style={active ? { backgroundColor: npsBg, borderColor: npsBg } : undefined}
                >
                  {n}
                </button>
              );
            })}
          </div>
          {(field.type === "nps" || field.low_label || field.start_label) && (
            <div className="flex justify-between text-[11px] text-slate-500">
              <span>{field.low_label || field.start_label || "Not at all likely"}</span>
              {field.middle_label && <span>{field.middle_label}</span>}
              <span>{field.high_label || field.end_label || "Extremely likely"}</span>
            </div>
          )}
          {field.type === "nps" && field.show_classification && npsClass && (
            <span className="inline-block text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              Classification: {npsClass}
            </span>
          )}
        </div>
      );
    }

    if (field.type === "likert") {
      const opts = field.options?.length
        ? field.options
        : ["Strongly Disagree", "Disagree", "Neutral", "Agree", "Strongly Agree"];
      return (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
          {opts.map((opt) => {
            const active = value === opt;
            return (
              <button
                key={opt}
                type="button"
                disabled={isDisabled}
                onClick={() => onChange(opt)}
                className={`px-2.5 py-2 rounded-lg text-xs font-medium border text-center transition ${
                  active
                    ? "text-white"
                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-indigo-400"
                }`}
                style={active ? { backgroundColor: resolvedAccent, borderColor: resolvedAccent } : undefined}
              >
                {opt}
              </button>
            );
          })}
        </div>
      );
    }

    if (field.type === "matrix") {
      const rows = field.rows?.length ? field.rows : ["Ease of Use", "Performance", "Support"];
      const cols = field.columns?.length ? field.columns : ["Poor", "Fair", "Good", "Excellent"];
      const matrixVal: Record<string, string> = value && typeof value === "object" ? value : {};
      return (
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-xs">
            <thead>
              <tr
                className="bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800"
                style={{ backgroundColor: design.header_bg_color || undefined }}
              >
                <th className="text-left p-2.5 font-medium text-slate-600 dark:text-slate-400">Criteria</th>
                {cols.map((c) => (
                  <th key={c} className="text-center p-2.5 font-medium text-slate-600 dark:text-slate-400">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r}
                  className={`border-b last:border-b-0 border-slate-200 dark:border-slate-800 ${
                    design.row_hover !== false ? "hover:bg-slate-50/70 dark:hover:bg-slate-800/40" : ""
                  }`}
                >
                  <td className="p-2.5 font-medium text-slate-800 dark:text-slate-200">{r}</td>
                  {cols.map((c) => (
                    <td key={c} className="p-2.5 text-center">
                      <input
                        type="radio"
                        name={`${field.key}-${r}`}
                        checked={matrixVal[r] === c}
                        disabled={isDisabled}
                        onChange={() => onChange({ ...matrixVal, [r]: c })}
                        className="accent-indigo-600 w-4 h-4 cursor-pointer"
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    if (field.type === "ranking") {
      const baseOpts = field.options?.length ? field.options : ["Priority 1", "Priority 2", "Priority 3"];
      const order: string[] = Array.isArray(value) && value.length ? value : baseOpts;
      const move = (idx: number, dir: -1 | 1) => {
        const next = [...order];
        const target = idx + dir;
        if (target < 0 || target >= next.length) return;
        [next[idx], next[target]] = [next[target], next[idx]];
        onChange(next);
      };
      return (
        <div className="space-y-1.5">
          {order.map((item, idx) => (
            <div
              key={item}
              className="flex items-center justify-between px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm"
              style={{ borderRadius: resolvedRadius }}
            >
              <div className="flex items-center gap-2.5">
                {design.show_rank_badges !== false && (
                  <span
                    className="w-6 h-6 rounded-md text-xs font-bold flex items-center justify-center text-white"
                    style={{ backgroundColor: resolvedAccent }}
                  >
                    {idx + 1}
                  </span>
                )}
                <span className="text-slate-800 dark:text-slate-200">{item}</span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={isDisabled || idx === 0}
                  onClick={() => move(idx, -1)}
                  className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={isDisabled || idx === order.length - 1}
                  onClick={() => move(idx, 1)}
                  className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      );
    }

    // 9. Date & Time
    if (field.type === "date") {
      return (
        <input
          type="date"
          min={field.min_date || undefined}
          max={field.max_date || undefined}
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
          disabled={isDisabled}
          className={baseInputClass}
          style={inputInlineStyle}
        />
      );
    }
    if (field.type === "time") {
      return (
        <input
          type="time"
          min={field.min_time || undefined}
          max={field.max_time || undefined}
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
          disabled={isDisabled}
          className={baseInputClass}
          style={inputInlineStyle}
        />
      );
    }
    if (field.type === "datetime") {
      return (
        <input
          type="datetime-local"
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
          disabled={isDisabled}
          className={baseInputClass}
          style={inputInlineStyle}
        />
      );
    }
    if (field.type === "date_range") {
      const range = value && typeof value === "object" ? value : { start: "", end: "" };
      let durationDays: number | null = null;
      if (range.start && range.end) {
        const diff = Math.round(
          (new Date(range.end).getTime() - new Date(range.start).getTime()) / (1000 * 60 * 60 * 24)
        );
        if (Number.isFinite(diff) && diff >= 0) durationDays = diff;
      }
      return (
        <div className="space-y-2">
          <div
            className={
              design.range_layout === "stacked" ? "space-y-2.5" : "grid grid-cols-1 sm:grid-cols-2 gap-2.5"
            }
          >
            <div>
              <span className="text-[11px] text-slate-500 block mb-1">{field.start_label || "Start Date"}</span>
              <input
                type="date"
                value={range.start || ""}
                onChange={(e) => onChange({ ...range, start: e.target.value })}
                disabled={isDisabled}
                className={baseInputClass}
                style={inputInlineStyle}
              />
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block mb-1">{field.end_label || "End Date"}</span>
              <input
                type="date"
                value={range.end || ""}
                onChange={(e) => onChange({ ...range, end: e.target.value })}
                disabled={isDisabled}
                className={baseInputClass}
                style={inputInlineStyle}
              />
            </div>
          </div>
          {design.show_duration_summary !== false && durationDays !== null && (
            <span className="inline-block text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
              Duration: {durationDays} {durationDays === 1 ? "day" : "days"}
            </span>
          )}
        </div>
      );
    }
    if (field.type === "appointment" || field.type === "availability") {
      const slots = field.options?.length ? field.options : ["09:30 AM", "11:00 AM", "02:00 PM", "04:30 PM"];
      return (
        <div className="space-y-2">
          <div
            className={
              design.slot_layout === "list"
                ? "space-y-1.5"
                : "grid grid-cols-2 sm:grid-cols-4 gap-2"
            }
          >
            {slots.map((slot) => {
              const active = value === slot;
              return (
                <button
                  key={slot}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => onChange(slot)}
                  className={`flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border text-xs font-medium transition ${
                    active
                      ? "text-white"
                      : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-indigo-400"
                  }`}
                  style={active ? { backgroundColor: resolvedAccent, borderColor: resolvedAccent } : undefined}
                >
                  {field.type === "appointment" ? (
                    <Clock className="w-3.5 h-3.5" />
                  ) : (
                    <Calendar className="w-3.5 h-3.5" />
                  )}
                  {slot}
                </button>
              );
            })}
          </div>
          {field.type === "appointment" && design.show_booking_summary && value && (
            <div className="text-[11px] text-slate-500">
              Selected: <strong>{value}</strong> ({field.duration_minutes || 30} min · {field.timezone || "Asia/Kolkata"})
            </div>
          )}
        </div>
      );
    }

    // 10. Location
    if (field.type === "address") {
      const enabled: string[] = Array.isArray(field.enabled_components)
        ? field.enabled_components
        : ["line1", "city", "state", "postal", "country"];
      const addr =
        value && typeof value === "object"
          ? value
          : { street: "", line2: "", city: "", state: "", postal: "", country: "" };
      const twoCols = Number(design.address_columns || 2) === 2;
      return (
        <div className="space-y-2.5">
          {enabled.includes("line1") && (
            <input
              type="text"
              value={addr.street || ""}
              onChange={(e) => onChange({ ...addr, street: e.target.value })}
              placeholder="Street address"
              disabled={isDisabled}
              className={baseInputClass}
              style={inputInlineStyle}
            />
          )}
          {enabled.includes("line2") && (
            <input
              type="text"
              value={addr.line2 || ""}
              onChange={(e) => onChange({ ...addr, line2: e.target.value })}
              placeholder="Apartment, suite, landmark (optional)"
              disabled={isDisabled}
              className={baseInputClass}
              style={inputInlineStyle}
            />
          )}
          <div className={twoCols ? "grid grid-cols-1 sm:grid-cols-2 gap-2.5" : "space-y-2.5"}>
            {enabled.includes("city") && (
              <input
                type="text"
                value={addr.city || ""}
                onChange={(e) => onChange({ ...addr, city: e.target.value })}
                placeholder="City"
                disabled={isDisabled}
                className={baseInputClass}
                style={inputInlineStyle}
              />
            )}
            {enabled.includes("state") && (
              <input
                type="text"
                value={addr.state || ""}
                onChange={(e) => onChange({ ...addr, state: e.target.value })}
                placeholder="State / Province"
                disabled={isDisabled}
                className={baseInputClass}
                style={inputInlineStyle}
              />
            )}
            {enabled.includes("postal") && (
              <input
                type="text"
                value={addr.postal || ""}
                onChange={(e) => onChange({ ...addr, postal: e.target.value })}
                placeholder="Postal / PIN code"
                disabled={isDisabled}
                className={baseInputClass}
                style={inputInlineStyle}
              />
            )}
            {enabled.includes("country") && (
              <input
                type="text"
                value={addr.country || ""}
                onChange={(e) => onChange({ ...addr, country: e.target.value })}
                placeholder="Country"
                disabled={isDisabled}
                className={baseInputClass}
                style={inputInlineStyle}
              />
            )}
          </div>
        </div>
      );
    }
    if (field.type === "location_consent") {
      const precision = Number(field.coordinate_precision || 4);
      const captureLocation = () => {
        if (!navigator.geolocation) return;
        setLocLoading(true);
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            onChange({
              lat: Number(pos.coords.latitude.toFixed(precision)),
              lng: Number(pos.coords.longitude.toFixed(precision)),
            });
            setLocLoading(false);
          },
          () => setLocLoading(false),
          { enableHighAccuracy: Boolean(field.high_accuracy) }
        );
      };
      return (
        <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50">
          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <MapPin className="w-4 h-4 text-indigo-500 shrink-0" />
            {value?.lat && design.show_coordinates !== false ? (
              <span className="font-mono">
                {value.lat}, {value.lng}
              </span>
            ) : (
              <span>{field.consent_text || "Location is only captured when you grant consent"}</span>
            )}
          </div>
          <button
            type="button"
            disabled={isDisabled || locLoading}
            onClick={captureLocation}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-700 shrink-0"
          >
            {locLoading ? "Locating..." : value?.lat ? "Update" : design.permission_button_label || "Share Location"}
          </button>
        </div>
      );
    }

    // 11. Compliance & Verification
    if (field.type === "consent_checkbox" || field.type === "terms_acceptance") {
      const checked = Boolean(value);
      return (
        <div className="space-y-2">
          {field.type === "terms_acceptance" && field.show_scrollable_preview && field.terms_content && (
            <div
              className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-xs text-slate-600 dark:text-slate-400 overflow-y-auto leading-relaxed"
              style={{ maxHeight: `${Number(design.terms_container_height || 120)}px` }}
            >
              {field.terms_content}
            </div>
          )}
          <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 cursor-pointer">
            <input
              type="checkbox"
              checked={checked}
              disabled={isDisabled}
              onChange={(e) => onChange(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded"
              style={{ accentColor: design.checked_color || resolvedAccent }}
            />
            <span className="text-sm text-slate-700 dark:text-slate-200">
              {field.consent_statement ||
                field.description ||
                (field.type === "terms_acceptance"
                  ? "I have read and agree to the Terms of Service and Privacy Policy."
                  : "I explicitly consent to the collection and processing of this response.")}
            </span>
          </label>
        </div>
      );
    }

    if (field.type === "anti_spam") {
      return (
        <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50">
          <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Human check: What is 4 + 3?</span>
          </div>
          <input
            type="text"
            value={value ?? ""}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Answer"
            disabled={isDisabled}
            className="w-24 px-2.5 py-1.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-center"
          />
        </div>
      );
    }

    // 12. Repeating Group / Dynamic Collection
    if (field.type === "repeating_group" || field.type === "dynamic_collection") {
      const rows: Array<{ label: string; detail: string }> =
        Array.isArray(value) && value.length ? value : [{ label: "", detail: "" }];
      const maxItems = Number(field.max_items || 20);
      return (
        <div className="space-y-2">
          {rows.map((row, idx) => (
            <div key={idx} className="flex items-center gap-2">
              {design.show_item_numbers && (
                <span className="text-xs font-mono text-slate-400 w-5 text-center shrink-0">{idx + 1}.</span>
              )}
              <input
                type="text"
                value={row.label}
                onChange={(e) => {
                  const next = rows.map((r, i) => (i === idx ? { ...r, label: e.target.value } : r));
                  onChange(next);
                }}
                placeholder={field.item_label_placeholder || `Item ${idx + 1}`}
                disabled={isDisabled}
                className={baseInputClass}
                style={inputInlineStyle}
              />
              <input
                type="text"
                value={row.detail}
                onChange={(e) => {
                  const next = rows.map((r, i) => (i === idx ? { ...r, detail: e.target.value } : r));
                  onChange(next);
                }}
                placeholder={field.item_detail_placeholder || "Details / value"}
                disabled={isDisabled}
                className={baseInputClass}
                style={inputInlineStyle}
              />
              {rows.length > 1 && field.allow_remove !== false && (
                <button
                  type="button"
                  onClick={() => onChange(rows.filter((_, i) => i !== idx))}
                  className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
          {field.allow_add !== false && rows.length < maxItems && (
            <button
              type="button"
              disabled={isDisabled}
              onClick={() => onChange([...rows, { label: "", detail: "" }])}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              <Plus className="w-3.5 h-3.5" /> Add item
            </button>
          )}
        </div>
      );
    }

    // 13. Payment Checkout (SampattuPay sandbox summary)
    if (field.type === "payment_checkout") {
      const calcAmt =
        field.amount_mode === "calculated" && field.amount_formula
          ? safePreviewFormula(field.amount_formula, allAnswers).value
          : null;
      const displayAmt = calcAmt ?? Number(field.fixed_amount || 499);
      const curr = field.currency === "USD" ? "$" : "₹";
      return (
        <div
          className="p-4 rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/60 dark:bg-amber-950/20 space-y-2"
          style={{ borderRadius: resolvedRadius }}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-950 dark:text-amber-100">
              <CreditCard className="w-4 h-4 text-amber-600" />
              <span>{field.payment_description || field.label || "Payment Checkout"}</span>
            </div>
            <span className="text-sm font-bold text-amber-900 dark:text-amber-200 font-mono">
              {curr}
              {displayAmt}
            </span>
          </div>
          <p className="text-xs text-amber-900/80 dark:text-amber-200/80">
            Sandbox payment mode ({field.gateway || "sampattupay_sandbox"}). Configure live credentials in Workspace Billing before accepting real charges.
          </p>
        </div>
      );
    }

    // 14. Standard text / location sub-fields / custom validation
    return (
      <input
        type="text"
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
        placeholder={
          field.placeholder ||
          (field.type === "state"
            ? "State / Province"
            : field.type === "city"
            ? "City"
            : field.type === "postal_code"
            ? "Postal / PIN Code"
            : `Enter ${field.label?.toLowerCase() || "value"}...`)
        }
        disabled={isDisabled}
        className={baseInputClass}
        style={inputInlineStyle}
      />
    );
  };

  const hideLabel =
    field.type === "consent_checkbox" ||
    field.type === "terms_acceptance" ||
    design.label_position === "hidden" ||
    design.label_visible === false;
  const sideLabel = design.label_position === "left" && !hideLabel;

  return (
    <div
      className={sideLabel ? "grid grid-cols-1 sm:grid-cols-12 gap-2 sm:items-start" : "space-y-1.5"}
      style={containerStyle}
    >
      {!hideLabel && (
        <div className={sideLabel ? "sm:col-span-4 pt-1.5" : ""}>
          <label
            className="block text-sm font-medium text-slate-900 dark:text-slate-100"
            style={{
              color: design.label_color || undefined,
              fontWeight: design.font_weight || undefined,
            }}
          >
            {field.label}
            {field.required && <span className="text-rose-500 ml-1">*</span>}
          </label>
          {field.description && (
            <p
              className="text-xs text-slate-500 dark:text-slate-400 mt-0.5"
              style={{ color: design.description_color || undefined }}
            >
              {field.description}
            </p>
          )}
        </div>
      )}
      <div className={sideLabel ? "sm:col-span-8 space-y-1" : "space-y-1"}>
        {renderInput()}
        {error && (
          <p
            className="flex items-center gap-1.5 text-xs text-rose-600 dark:text-rose-400 mt-1"
            style={{ color: design.error_color || undefined }}
          >
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{error}</span>
          </p>
        )}
      </div>
    </div>
  );
}
