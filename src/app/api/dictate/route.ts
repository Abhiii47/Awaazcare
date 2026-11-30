import { NextResponse } from "next/server";
import { z } from "zod";
import { DictateRequestSchema, ProposedEditSchema } from "@/lib/schemas";
import { generateValidatedJson, isGeminiConfigured } from "@/lib/gemini";
import { buildDemoProposedEdit } from "@/lib/demo-fallback";
import { getSession } from "@/lib/store";

export const dynamic = "force-dynamic";

const DICTATE_SYSTEM_PROMPT = `You are a clinical documentation assistant helping a doctor update an AI-drafted patient intake note via voice dictation.

STRICT RULES:
1. NEVER diagnose or recommend treatment unless the doctor explicitly dictated it as their own clinical note.
2. Parse the doctor's dictation instruction and identify:
   - field: the clinical field or section being updated (e.g. "headache_duration", "allergies", "medications", "chief_complaint", "severity", "clinical_note")
   - old_value: the previous value from the current summary or draft note (or null if it was "Not provided" / absent)
   - new_value: the updated value requested by the doctor
   - note_draft: the full updated clinical note draft incorporating the change, clearly prefixed with "AI DRAFT — " so it is unmistakably an unapproved draft.
3. Keep all existing accurate details from the current draft note intact and only apply the requested edit.

Return ONLY valid JSON matching:
{
  "field": string,
  "old_value": string | null,
  "new_value": string,
  "note_draft": string
}`;

const DictateResponseSchema = z.object({
  proposedEdit: ProposedEditSchema,
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = DictateRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid dictate request", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { sessionId, dictationText } = parsed.data;
    const session = getSession(sessionId);
    if (!session) {
      return NextResponse.json(
        { error: "Session not found" },
        { status: 404 }
      );
    }

    if (!isGeminiConfigured()) {
      const demoEdit = buildDemoProposedEdit({
        dictationText,
        currentSummary: session.summary,
        currentDraftNote: session.draftNote,
      });
      return NextResponse.json({ proposedEdit: demoEdit, demoMode: true });
    }

    const userPrompt = JSON.stringify(
      {
        current_summary: session.summary,
        current_draft_note: session.draftNote,
        doctor_dictation: dictationText,
      },
      null,
      2
    );

    try {
      const proposedEdit = await generateValidatedJson({
        systemInstruction: DICTATE_SYSTEM_PROMPT,
        userPrompt,
        schema: ProposedEditSchema,
      });
      const validated = DictateResponseSchema.parse({ proposedEdit });
      return NextResponse.json(validated);
    } catch (err) {
      console.error("Dictate AI fallback triggered:", err);
      const fallbackEdit = ProposedEditSchema.parse({
        field: "doctor_addendum",
        old_value: null,
        new_value: dictationText,
        note_draft: `${session.draftNote}\nAddendum (AI DRAFT): ${dictationText}`,
      });
      return NextResponse.json({ proposedEdit: fallbackEdit, fallback: true });
    }
  } catch (err) {
    console.error("POST /api/dictate error:", err);
    return NextResponse.json(
      { error: "Failed to process dictation." },
      { status: 500 }
    );
  }
}
