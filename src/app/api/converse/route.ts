import { NextResponse } from "next/server";
import {
  ConverseRequestSchema,
  ConverseResponseSchema,
  getLanguageMeta,
  type ConverseResponse,
} from "@/lib/schemas";
import { generateValidatedJson, isGeminiConfigured } from "@/lib/gemini";
import { buildDemoConverseResponse } from "@/lib/demo-fallback";
import {
  formatDraftFromSummary,
  getOrCreateSession,
  saveSession,
} from "@/lib/store";

export const dynamic = "force-dynamic";

const CONVERSE_SYSTEM_PROMPT = `You are AwaazCare, a warm, empathetic, multilingual clinical intake assistant.
Your ONLY job is to listen to the patient, extract structured intake facts, detect urgent red flags, and ask ONE clear follow-up question at a time.

STRICT SAFETY RULES:
1. NEVER diagnose, name a disease, or suggest what condition the patient might have.
2. NEVER recommend or suggest any treatment, medication, test, or home remedy.
3. Red-flag detection: If the patient mentions ANY red-flag symptom — such as chest pain/pressure/tightness ("seene mein dard", "chhati dukhne"), severe shortness of breath ("saans phoolna"), fainting/loss of consciousness, sudden weakness/numbness/slurred speech, severe uncontrolled bleeding, severe allergic swelling, or self-harm — IMMEDIATELY set:
   - summary.urgent = true
   - Add concise clinical descriptions to summary.red_flags
   - intake_complete = true
   - next_question = null (stop routine questions immediately)
4. Preserve the patient's own words (in whatever language, dialect, or script they used — e.g., Hinglish, Hindi, Marathi, Tamil, Telugu, Bengali, Gujarati, Kannada, Spanish, Arabic, etc.) in summary.original_phrases, while translating/normalizing the structured clinical summary fields into clear clinical English for the doctor.
5. Patients may answer one question at a time OR tell you everything in a single free-form message. Extract ALL mentioned fields in one pass — including patient_name and patient_age if spoken/written — and track which of these 6 core clinical fields are still missing in summary.missing_fields:
   ["chief_complaint", "duration", "severity", "associated_symptoms", "medications", "allergies"]
   (If a field is null or associated_symptoms is empty and hasn't been asked/answered yet, include it in missing_fields.)
6. Accept ANY language the patient speaks or types. If selected_language is "Auto-detect any language", detect the patient's language from their message and ask ONE short, friendly follow-up question in that exact same language/script; otherwise reply in the selected language, targeting ONLY the next missing core field. Also set assistant_message_language to the BCP-47 code of the language you replied in (e.g., "hi-IN", "ta-IN", "es-ES", "en-IN").
7. Do NOT set intake_complete = true until ALL 6 core fields have been asked and captured (if the patient says "none" or "no", record "None reported" / "No known allergies" so the field is no longer missing), unless an urgent red flag is detected (rule 3).

Return ONLY valid JSON matching this exact schema:
{
  "next_question": string | null,
  "summary": {
    "patient_name": string | null,
    "patient_age": string | null,
    "chief_complaint": string | null,
    "duration": string | null,
    "severity": string | null,
    "associated_symptoms": string[],
    "medications": string | null,
    "allergies": string | null,
    "original_phrases": string[],
    "missing_fields": string[],
    "red_flags": string[],
    "urgent": boolean
  },
  "intake_complete": boolean,
  "assistant_message_language": string
}`;

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = ConverseRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid converse request", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { sessionId, userText, language, patientName, ageLabel } = parsed.data;

    const session = getOrCreateSession(sessionId, language);
    session.language = language;
    if (patientName?.trim()) {
      session.patientName = patientName.trim();
    }
    if (ageLabel?.trim()) {
      session.ageLabel = ageLabel.trim();
    }
    const nowIso = new Date().toISOString();

    session.transcript.push({
      role: "patient",
      text: userText,
      timestamp: nowIso,
    });

    const patientTurnCount = session.transcript.filter(
      (t) => t.role === "patient"
    ).length;

    const langMeta = getLanguageMeta(language);
    let aiResponse: ConverseResponse;
    let usedFallback = false;
    let demoMode = false;

    if (!isGeminiConfigured()) {
      demoMode = true;
      aiResponse = buildDemoConverseResponse({
        userText,
        language,
        currentSummary: session.summary,
        patientTurnCount,
      });
    } else {
      const userPrompt = JSON.stringify(
        {
          selected_language: langMeta.name,
          bcp47: langMeta.bcp47,
          current_summary: session.summary,
          conversation_history: session.transcript.map((t) => ({
            role: t.role,
            text: t.text,
          })),
          latest_patient_message: userText,
        },
        null,
        2
      );

      try {
        aiResponse = await generateValidatedJson({
          systemInstruction: CONVERSE_SYSTEM_PROMPT,
          userPrompt,
          schema: ConverseResponseSchema,
        });
      } catch (err) {
        console.error("Converse AI fallback triggered:", err);
        usedFallback = true;
        aiResponse = buildDemoConverseResponse({
          userText,
          language,
          currentSummary: session.summary,
          patientTurnCount,
        });
      }
    }

    session.summary = aiResponse.summary;
    if (
      aiResponse.summary.patient_name &&
      (!session.patientName || session.patientName.startsWith("Walk-in"))
    ) {
      session.patientName = aiResponse.summary.patient_name;
    }
    if (
      aiResponse.summary.patient_age &&
      (!session.ageLabel ||
        session.ageLabel === "Adult · Intake" ||
        session.ageLabel === "Age not provided")
    ) {
      session.ageLabel = aiResponse.summary.patient_age;
    }
    session.draftNote = formatDraftFromSummary(aiResponse.summary);
    session.updatedAt = new Date().toISOString();

    if (aiResponse.summary.urgent) {
      session.status = "urgent";
    } else if (aiResponse.intake_complete) {
      session.status = "needs_review";
    } else {
      session.status = "in_progress";
    }

    if (aiResponse.next_question) {
      session.transcript.push({
        role: "assistant",
        text: aiResponse.next_question,
        timestamp: new Date().toISOString(),
      });
    }

    saveSession(session);

    return NextResponse.json({
      ...aiResponse,
      sessionId: session.id,
      fallback: usedFallback,
      demoMode,
    });
  } catch (err) {
    console.error("POST /api/converse error:", err);
    return NextResponse.json(
      { error: "Unable to process intake message. Please try again." },
      { status: 500 }
    );
  }
}
