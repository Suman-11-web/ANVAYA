import React, { useEffect, useMemo, useRef, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Lock,
  RotateCcw,
  Save,
  WifiOff,
} from "lucide-react";
import { apiRequest } from "../../lib/api";
import { cacheFormOffline, enqueueOfflineSubmission, listQueuedSubmissions, removeQueuedSubmission } from "../../lib/offlineDb";
import { Button, Card, Input } from "../../components/ui/Primitives";
import { FieldRenderer, FormFieldSchema } from "../../components/forms/FieldRenderer";
import { getFieldGridColClass, type ViewportMode } from "../../lib/fieldDesignEngine";

function evaluateCondition(cond: any, answers: Record<string, any>): boolean {
  const actual = answers[cond.field];
  const expected = cond.value;
  switch (cond.op) {
    case "eq":
      return String(actual ?? "") === String(expected ?? "");
    case "neq":
      return String(actual ?? "") !== String(expected ?? "");
    case "contains":
      return String(actual ?? "").toLowerCase().includes(String(expected ?? "").toLowerCase());
    case "gt":
      return Number(actual) > Number(expected);
    case "lt":
      return Number(actual) < Number(expected);
    case "is_not_empty":
      return actual !== undefined && actual !== null && actual !== "" && !(Array.isArray(actual) && actual.length === 0);
    default:
      return false;
  }
}

export const PublicFormRendererPage: React.FC = () => {
  const { slug } = useParams();
  const [form, setForm] = useState<any>(null);
  const [error, setError] = useState("");
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [password, setPassword] = useState("");
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [submittedData, setSubmittedData] = useState<any>(null);
  const [offlineSaved, setOfflineSaved] = useState(false);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [draftRestored, setDraftRestored] = useState(false);
  const startedAt = useRef(Date.now());
  const idempotencyKey = useRef(`sub-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);

  const draftStorageKey = slug ? `anvaya_draft_${slug}` : "";

  useEffect(() => {
    const onOnline = async () => {
      setIsOffline(false);
      if (!slug) return;
      const queued = await listQueuedSubmissions(slug);
      if (queued.length > 0) {
        try {
          await apiRequest(`/api/v1/forms/public/${slug}/offline-sync/`, {
            method: "POST",
            body: { submissions: queued },
            skipAuth: true,
          });
          for (const item of queued) await removeQueuedSubmission(item.idempotency_key);
        } catch {
          // keep queued for next retry
        }
      }
    };
    const onOffline = () => setIsOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [slug]);

  useEffect(() => {
    if (!slug) return;
    apiRequest(`/api/v1/forms/public/${slug}/`, { skipAuth: true })
      .then((data) => {
        setForm(data);
        cacheFormOffline(slug, data).catch(() => {});
        // Restore saved draft if present
        try {
          const saved = localStorage.getItem(`anvaya_draft_${slug}`);
          if (saved) {
            const parsed = JSON.parse(saved);
            if (parsed && typeof parsed === "object" && Object.keys(parsed).length > 0) {
              setAnswers(parsed);
              setDraftRestored(true);
            }
          }
        } catch {
          // ignore storage errors
        }
      })
      .catch((err) => setError(err.message || "Form unavailable."));
  }, [slug]);

  // Sensitive field types excluded from local browser draft persistence
  const SENSITIVE_DRAFT_TYPES = useMemo(
    () => new Set([
      "password_input", "payment_amount", "payment_checkout", "signature",
      "file_upload", "multi_file_upload", "document_upload", "image_upload", "audio_recording", "video_upload",
    ]),
    []
  );

  const sanitizeForLocalPersistence = (raw: Record<string, any>) => {
    const fieldTypeByKey = new Map((form?.schema?.fields || []).map((f: FormFieldSchema) => [f.key, f.type]));
    const safe: Record<string, any> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (!SENSITIVE_DRAFT_TYPES.has(String(fieldTypeByKey.get(k) || ""))) {
        safe[k] = v;
      }
    }
    return safe;
  };

  // Save-and-resume localStorage persistence (excluding sensitive fields)
  useEffect(() => {
    if (!draftStorageKey || submittedData || !form) return;
    const safeAnswers = sanitizeForLocalPersistence(answers);
    if (Object.keys(safeAnswers).length > 0) {
      try {
        localStorage.setItem(draftStorageKey, JSON.stringify(safeAnswers));
      } catch {
        // ignore quota errors
      }
    }
  }, [answers, draftStorageKey, submittedData, form]);

  const allFields: FormFieldSchema[] = form?.schema?.fields || [];

  // Live conditional logic evaluation
  const { visibleFields, dynamicRequired } = useMemo(() => {
    const hidden = new Set<string>();
    const dynReq = new Set<string>();
    for (const rule of form?.logic_rules || []) {
      const conds = rule?.when?.conditions || [];
      const op = (rule?.when?.operator || "AND").toUpperCase();
      const matched =
        conds.length === 0
          ? false
          : op === "OR"
          ? conds.some((c: any) => evaluateCondition(c, answers))
          : conds.every((c: any) => evaluateCondition(c, answers));
      for (const act of rule?.then || []) {
        if (act.action === "show" && !matched && act.target) hidden.add(act.target);
        if (act.action === "hide" && matched && act.target) hidden.add(act.target);
        if (act.action === "require" && matched && act.target) dynReq.add(act.target);
      }
    }
    return {
      visibleFields: allFields.filter((f) => !hidden.has(f.key)),
      dynamicRequired: dynReq,
    };
  }, [allFields, form?.logic_rules, answers]);

  const isStepped = form?.experience_mode === "conversational" || form?.experience_mode === "one_by_one";
  const currentField = isStepped ? visibleFields[Math.min(step, Math.max(0, visibleFields.length - 1))] : null;

  const theme = {
    accent: form?.theme?.accent || "#4f46e5",
    bg: form?.theme?.bg || "#f8fafc",
    radius: form?.theme?.radius || "0.75rem",
    font: form?.theme?.font || "Inter",
    width: form?.theme?.width || "medium",
    showProgress: form?.theme?.showProgress !== false,
  };

  const widthClass =
    theme.width === "narrow" ? "max-w-xl" : theme.width === "wide" ? "max-w-3xl" : "max-w-2xl";

  const handleFieldChange = (key: string, val: any) => {
    setAnswers((prev) => ({ ...prev, [key]: val }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form || submitting) return;
    setSubmitting(true);
    setError("");
    setFieldErrors({});

    const payload = {
      answers,
      access_password: password,
      idempotency_key: idempotencyKey.current,
      completion_seconds: Math.max(1, Math.round((Date.now() - startedAt.current) / 1000)),
      device_category: window.innerWidth < 768 ? "mobile" : window.innerWidth < 1024 ? "tablet" : "desktop",
      experiment_variant: form.experiment_variant || "",
      language: navigator.language?.slice(0, 2) || "en",
    };

    try {
      if (!navigator.onLine && form.offline_enabled) {
        const safeOfflineAnswers = sanitizeForLocalPersistence(payload.answers);
        await enqueueOfflineSubmission({
          idempotency_key: payload.idempotency_key,
          slug: form.slug,
          answers: safeOfflineAnswers,
          completion_seconds: payload.completion_seconds,
          language: payload.language,
          created_at: new Date().toISOString(),
          status: "queued",
        });
        if (draftStorageKey) localStorage.removeItem(draftStorageKey);
        setOfflineSaved(true);
        return;
      }

      const res = await apiRequest(`/api/v1/forms/public/${form.slug}/submit/`, {
        method: "POST",
        body: payload,
        skipAuth: true,
      });
      if (draftStorageKey) localStorage.removeItem(draftStorageKey);
      setSubmittedData(res);
      if (res.redirect_url) {
        window.location.href = res.redirect_url;
      }
    } catch (err: any) {
      if (err?.data?.errors && typeof err.data.errors === "object") {
        setFieldErrors(err.data.errors);
        setError("Please review the highlighted fields before submitting.");
      } else {
        setError(err?.message || "Failed to submit form.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (error && !form) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-50 dark:bg-zinc-950 p-4">
        <Card className="max-w-md w-full p-8 text-center space-y-3">
          <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
          <h1 className="text-base font-semibold text-zinc-950 dark:text-white">Form Unavailable</h1>
          <p className="text-sm text-zinc-500">{error}</p>
          <Link to="/">
            <Button variant="secondary" size="sm">Return to Anvaya</Button>
          </Link>
        </Card>
      </div>
    );
  }

  if (!form) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-50 dark:bg-zinc-950 text-sm text-zinc-500 gap-2">
        <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
        Loading form...
      </div>
    );
  }

  if (submittedData || offlineSaved) {
    return (
      <div
        className="min-h-screen flex items-center justify-center p-4"
        style={{ backgroundColor: theme.bg, fontFamily: theme.font }}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          className="max-w-md w-full rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-8 text-center shadow-lg space-y-4"
        >
          <div
            className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center text-white shadow-sm"
            style={{ backgroundColor: theme.accent }}
          >
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-semibold text-zinc-950 dark:text-white">
            {offlineSaved ? "Saved Offline" : "Response Recorded"}
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {offlineSaved
              ? "You're currently offline. Your submission is safely queued and will sync automatically when you reconnect."
              : form.settings?.thank_you_message || "Thank you! Your response has been securely submitted."}
          </p>
          {submittedData?.response?.quiz_score !== null && submittedData?.response?.quiz_score !== undefined && (
            <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-sm font-semibold">
              Quiz Score: {submittedData.response.quiz_score}
            </div>
          )}
          <div className="pt-2">
            <button
              type="button"
              onClick={() => {
                setSubmittedData(null);
                setOfflineSaved(false);
                setAnswers({});
                setStep(0);
                idempotencyKey.current = `sub-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
              }}
              className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              Submit another response
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  const answeredCount = visibleFields.filter((f) => {
    const v = answers[f.key];
    return v !== undefined && v !== "" && v !== null && !(Array.isArray(v) && v.length === 0);
  }).length;
  const progressPct = isStepped
    ? Math.round(((step + 1) / Math.max(1, visibleFields.length)) * 100)
    : Math.round((answeredCount / Math.max(1, visibleFields.length)) * 100);

  return (
    <div
      className="min-h-screen py-8 sm:py-12 px-4 transition-colors"
      style={{ backgroundColor: theme.bg, fontFamily: theme.font }}
    >
      <div className={`${widthClass} mx-auto space-y-4`}>
        {/* Offline / Draft Banner */}
        {(isOffline || draftRestored) && (
          <div className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-white/90 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs shadow-xs">
            <div className="flex items-center gap-2 text-zinc-600 dark:text-zinc-300">
              {isOffline ? (
                <>
                  <WifiOff className="w-4 h-4 text-amber-500" />
                  <span>Offline mode active — submissions will queue locally.</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Your saved draft was restored.</span>
                </>
              )}
            </div>
            {draftRestored && (
              <button
                type="button"
                onClick={() => {
                  setAnswers({});
                  setDraftRestored(false);
                  if (draftStorageKey) localStorage.removeItem(draftStorageKey);
                }}
                className="inline-flex items-center gap-1 text-zinc-500 hover:text-rose-600 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" /> Clear
              </button>
            )}
          </div>
        )}

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-sm overflow-hidden"
        >
          {/* Accent Top Strip */}
          <div className="h-2 w-full" style={{ backgroundColor: theme.accent }} />

          {/* Progress Bar */}
          {theme.showProgress && visibleFields.length > 0 && (
            <div className="h-1 w-full bg-zinc-100 dark:bg-zinc-900">
              <div
                className="h-full transition-all duration-300"
                style={{ width: `${Math.max(4, progressPct)}%`, backgroundColor: theme.accent }}
              />
            </div>
          )}

          <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-6">
            {/* Form Header */}
            <div className="space-y-1.5 border-b border-zinc-100 dark:border-zinc-800/80 pb-5">
              <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">
                {form.title}
              </h1>
              {form.description && (
                <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {form.description}
                </p>
              )}
            </div>

            {/* Password Gate */}
            {form.requires_password && (
              <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50 space-y-2">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
                  <Lock className="w-3.5 h-3.5" /> Form Access Password
                </label>
                <Input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password to submit"
                />
              </div>
            )}

            {/* Fields */}
            {isStepped && currentField ? (
              <div className="space-y-6">
                <div className="text-xs font-medium text-zinc-400">
                  Question {step + 1} of {visibleFields.length}
                </div>
                <AnimatePresence mode="wait">
                  <motion.div
                    key={currentField.key}
                    initial={{ opacity: 0, x: 18 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -18 }}
                    transition={{ duration: 0.22 }}
                  >
                    <FieldRenderer
                      field={{ ...currentField, required: Boolean(currentField.required || dynamicRequired.has(currentField.key)) }}
                      value={answers[currentField.key]}
                      onChange={(v) => handleFieldChange(currentField.key, v)}
                      error={fieldErrors[currentField.key]}
                      mode="public"
                      formSlug={form.slug}
                      accentColor={theme.accent}
                      inputRadius={theme.radius}
                      allAnswers={answers}
                      formTheme={theme}
                      viewport={(typeof window !== "undefined" && window.innerWidth < 768 ? "mobile" : typeof window !== "undefined" && window.innerWidth < 1024 ? "tablet" : "desktop") as ViewportMode}
                    />
                  </motion.div>
                </AnimatePresence>

                <div className="flex items-center justify-between pt-3 border-t border-zinc-100 dark:border-zinc-800">
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={step === 0}
                    onClick={() => setStep((s) => Math.max(0, s - 1))}
                  >
                    <ArrowLeft className="w-4 h-4" /> Previous
                  </Button>
                  {step < visibleFields.length - 1 ? (
                    <Button
                      type="button"
                      onClick={() => setStep((s) => Math.min(visibleFields.length - 1, s + 1))}
                      style={{ backgroundColor: theme.accent }}
                    >
                      Next <ArrowRight className="w-4 h-4" />
                    </Button>
                  ) : (
                    <Button type="submit" disabled={submitting} style={{ backgroundColor: theme.accent }}>
                      {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                      {submitting ? "Submitting..." : form.settings?.submit_label || "Submit Response"}
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                  {visibleFields.map((field) => (
                    <div key={field.key} className={getFieldGridColClass(field.design?.width || field.width)}>
                      <FieldRenderer
                        field={{ ...field, required: Boolean(field.required || dynamicRequired.has(field.key)) }}
                        value={answers[field.key]}
                        onChange={(v) => handleFieldChange(field.key, v)}
                        error={fieldErrors[field.key]}
                        mode="public"
                        formSlug={form.slug}
                        accentColor={theme.accent}
                        inputRadius={theme.radius}
                        allAnswers={answers}
                        formTheme={theme}
                        viewport={(typeof window !== "undefined" && window.innerWidth < 768 ? "mobile" : typeof window !== "undefined" && window.innerWidth < 1024 ? "tablet" : "desktop") as ViewportMode}
                      />
                    </div>
                  ))}
                </div>

                {error && (
                  <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 text-xs text-rose-700 dark:text-rose-300">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="pt-3 flex items-center justify-between gap-4 border-t border-zinc-100 dark:border-zinc-800">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-medium text-white shadow-xs transition hover:opacity-95 disabled:opacity-60 cursor-pointer"
                    style={{ backgroundColor: theme.accent, borderRadius: theme.radius }}
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    {submitting ? "Submitting..." : form.settings?.submit_label || "Submit Response"}
                  </button>
                  <span className="text-[11px] text-zinc-400">
                    Powered by <Link to="/" className="font-semibold text-zinc-600 dark:text-zinc-300 hover:underline">anvaya.</Link>
                  </span>
                </div>
              </div>
            )}
          </form>
        </motion.div>
      </div>
    </div>
  );
};
