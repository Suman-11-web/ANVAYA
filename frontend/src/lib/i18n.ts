export interface LocaleOption {
  code: string;
  label: string;
  native: string;
  dir: "ltr" | "rtl";
}

export const SUPPORTED_LOCALES: LocaleOption[] = [
  { code: "en", label: "English", native: "English", dir: "ltr" },
  { code: "kn", label: "Kannada", native: "ಕನ್ನಡ", dir: "ltr" },
  { code: "hi", label: "Hindi", native: "हिन्दी", dir: "ltr" },
  { code: "ta", label: "Tamil", native: "தமிழ்", dir: "ltr" },
  { code: "te", label: "Telugu", native: "తెలుగు", dir: "ltr" },
  { code: "ml", label: "Malayalam", native: "മലയാളം", dir: "ltr" },
  { code: "mr", label: "Marathi", native: "मराठी", dir: "ltr" },
  { code: "bn", label: "Bengali", native: "বাংলা", dir: "ltr" },
  { code: "gu", label: "Gujarati", native: "ગુજરાતી", dir: "ltr" },
  { code: "fr", label: "French", native: "Français", dir: "ltr" },
  { code: "es", label: "Spanish", native: "Español", dir: "ltr" },
  { code: "de", label: "German", native: "Deutsch", dir: "ltr" },
  { code: "ar", label: "Arabic", native: "العربية", dir: "rtl" },
];

const DICT: Record<string, Record<string, string>> = {
  en: {
    tagline: "Beyond Forms. Beyond Data.",
    submit: "Submit",
    next: "Next",
    back: "Back",
    overview: "Overview",
    forms: "Forms",
    dataStudio: "Data Studio",
    flowStudio: "Flow Studio",
    aiStudio: "AI Studio",
    insights: "Insights",
    simulationLab: "Simulation Lab",
    marketplace: "Marketplace",
    settings: "Settings",
  },
  kn: {
    tagline: "ಫಾರ್ಮ್‌ಗಳಿಗಿಂತ ಮಿಗಿಲು. ಡೇಟಾಗಿಂತ ಮಿಗಿಲು.",
    submit: "ಸಲ್ಲಿಸಿ",
    next: "ಮುಂದೆ",
    back: "ಹಿಂದೆ",
    overview: "ಅವಲೋಕನ",
    forms: "ಫಾರ್ಮ್‌ಗಳು",
    dataStudio: "ಡೇಟಾ ಸ್ಟುಡಿಯೋ",
    flowStudio: "ಫ್ಲೋ ಸ್ಟುಡಿಯೋ",
    aiStudio: "AI ಸ್ಟುಡಿಯೋ",
    insights: "ವಿಶ್ಲೇಷಣೆ",
    simulationLab: "ಸಿಮ್ಯುಲೇಶನ್ ಲ್ಯಾಬ್",
    marketplace: "ಮಾರ್ಕೆಟ್‌ಪ್ಲೇಸ್",
    settings: "ಸೆಟ್ಟಿಂಗ್‌ಗಳು",
  },
  hi: {
    tagline: "फ़ॉर्म से आगे। डेटा से आगे।",
    submit: "सबमिट करें",
    next: "आगे",
    back: "पीछे",
    overview: "अवलोकन",
    forms: "फ़ॉर्म",
    dataStudio: "डेटा स्टूडियो",
    flowStudio: "फ़्लो स्टूडियो",
    aiStudio: "AI स्टूडियो",
    insights: "इनसाइट्स",
    simulationLab: "सिमुलेशन लैब",
    marketplace: "मार्केटप्लेस",
    settings: "सेटिंग्स",
  },
  ar: {
    tagline: "أبعد من النماذج. أبعد من البيانات.",
    submit: "إرسال",
    next: "التالي",
    back: "رجوع",
    overview: "نظرة عامة",
    forms: "النماذج",
    dataStudio: "استوديو البيانات",
    flowStudio: "استوديو التدفق",
    aiStudio: "استوديو الذكاء الاصطناعي",
    insights: "التحليلات",
    simulationLab: "مختبر المحاكاة",
    marketplace: "المتجر",
    settings: "الإعدادات",
  },
};

export function t(locale: string, key: string): string {
  return DICT[locale]?.[key] || DICT.en[key] || key;
}

export function getLocaleDir(locale: string): "ltr" | "rtl" {
  return SUPPORTED_LOCALES.find((l) => l.code === locale)?.dir || "ltr";
}
