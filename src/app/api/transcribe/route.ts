import { NextResponse } from "next/server";
import { TranscribeRequestSchema } from "@/lib/schemas";
import { isGeminiConfigured, transcribeAudioWithGemini } from "@/lib/gemini";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = TranscribeRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid transcribe request", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    if (!isGeminiConfigured()) {
      return NextResponse.json(
        {
          error:
            "GEMINI_API_KEY is not set. Use the text box below to type your response.",
          code: "MISSING_API_KEY",
        },
        { status: 503 }
      );
    }

    const { audio, mimeType, language } = parsed.data;
    const text = await transcribeAudioWithGemini(audio, mimeType, language);
    return NextResponse.json({ text });
  } catch (err) {
    console.error("POST /api/transcribe error:", err);
    return NextResponse.json(
      {
        error:
          "Could not transcribe audio right now. Please type your response below.",
      },
      { status: 500 }
    );
  }
}
