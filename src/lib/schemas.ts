import { z } from "zod";

export const LanguageSchema = z.string().min(1).default("auto");
export type Language = z.infer<typeof LanguageSchema>;

export interface LanguageMeta {
  label: string;
  nativeLabel: string;
  bcp47: string;
  name: string;
}

export const LANGUAGE_META: Record<string, LanguageMeta> = {
  auto: { label: "Any Language", nativeLabel: "Auto / Any", bcp47: "en-IN", name: "Auto-detect any language" },
  en: { label: "English", nativeLabel: "English", bcp47: "en-IN", name: "English" },
  hi: { label: "Hindi", nativeLabel: "हिंदी", bcp47: "hi-IN", name: "Hindi" },
  mr: { label: "Marathi", nativeLabel: "मराठी", bcp47: "mr-IN", name: "Marathi" },
  ta: { label: "Tamil", nativeLabel: "தமிழ்", bcp47: "ta-IN", name: "Tamil" },
  te: { label: "Telugu", nativeLabel: "తెలుగు", bcp47: "te-IN", name: "Telugu" },
  bn: { label: "Bengali", nativeLabel: "বাংলা", bcp47: "bn-IN", name: "Bengali" },
  gu: { label: "Gujarati", nativeLabel: "ગુજરાતી", bcp47: "gu-IN", name: "Gujarati" },
  kn: { label: "Kannada", nativeLabel: "ಕನ್ನಡ", bcp47: "kn-IN", name: "Kannada" },
  ml: { label: "Malayalam", nativeLabel: "മലയാളം", bcp47: "ml-IN", name: "Malayalam" },
  pa: { label: "Punjabi", nativeLabel: "ਪੰਜਾਬੀ", bcp47: "pa-IN", name: "Punjabi" },
  ur: { label: "Urdu", nativeLabel: "اردو", bcp47: "ur-IN", name: "Urdu" },
  es: { label: "Spanish", nativeLabel: "Español", bcp47: "es-ES", name: "Spanish" },
  fr: { label: "French", nativeLabel: "Français", bcp47: "fr-FR", name: "French" },
  ar: { label: "Arabic", nativeLabel: "العربية", bcp47: "ar-SA", name: "Arabic" },
};

export function getLanguageMeta(lang: string): LanguageMeta {
  const normalized = (lang || "auto").trim();
  if (LANGUAGE_META[normalized]) return LANGUAGE_META[normalized];
  const base = normalized.split("-")[0].toLowerCase();
  if (LANGUAGE_META[base]) return LANGUAGE_META[base];
  return {
    label: normalized,
    nativeLabel: normalized,
    bcp47: normalized.includes("-") ? normalized : "en-IN",
    name: normalized,
  };
}

export const SummarySchema = z.object({
  patient_name: z.string().nullable().optional(),
  patient_age: z.string().nullable().optional(),
  chief_complaint: z.string().nullable(),
  duration: z.string().nullable(),
  severity: z.string().nullable(),
  associated_symptoms: z.array(z.string()),
  medications: z.string().nullable(),
  allergies: z.string().nullable(),
  original_phrases: z.array(z.string()),
  missing_fields: z.array(z.string()),
  red_flags: z.array(z.string()),
  urgent: z.boolean(),
});
export type Summary = z.infer<typeof SummarySchema>;

export const ConverseResponseSchema = z.object({
  next_question: z.string().nullable(),
  summary: SummarySchema,
  intake_complete: z.boolean(),
  assistant_message_language: z.string(),
});
export type ConverseResponse = z.infer<typeof ConverseResponseSchema>;

export const ProposedEditSchema = z.object({
  field: z.string(),
  old_value: z.string().nullable(),
  new_value: z.string(),
  note_draft: z.string(),
});
export type ProposedEdit = z.infer<typeof ProposedEditSchema>;

export const SessionStatusSchema = z.enum([
  "in_progress",
  "needs_review",
  "urgent",
  "approved",
]);
export type SessionStatus = z.infer<typeof SessionStatusSchema>;

export interface TranscriptTurn {
  role: "patient" | "assistant";
  text: string;
  timestamp: string;
}

export interface PatientSession {
  id: string;
  patientName: string;
  ageLabel: string;
  language: Language;
  status: SessionStatus;
  createdAt: string;
  updatedAt: string;
  summary: Summary;
  transcript: TranscriptTurn[];
  draftNote: string;
  approvedNote: string | null;
  approvedAt: string | null;
}

// API request schemas
export const TranscribeRequestSchema = z.object({
  audio: z.string().min(1, "Audio payload is required"),
  mimeType: z.string().min(1).default("audio/webm"),
  language: LanguageSchema.default("en"),
});

export const ConverseRequestSchema = z.object({
  sessionId: z.string().min(1),
  userText: z.string().min(1, "User text is required"),
  language: LanguageSchema.default("auto"),
  patientName: z.string().optional(),
  ageLabel: z.string().optional(),
});

export const DictateRequestSchema = z.object({
  sessionId: z.string().min(1),
  dictationText: z.string().min(1, "Dictation text is required"),
});

export const ApproveRequestSchema = z.object({
  approvedNote: z.string().min(1, "Approved note cannot be empty"),
});
