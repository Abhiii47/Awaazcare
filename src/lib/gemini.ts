import { GoogleGenerativeAI } from "@google/generative-ai";
import { z } from "zod";
import { LANGUAGE_META, type Language } from "./schemas";

const DEFAULT_MODEL = "gemini-3.8-flash";
let geminiCooldownUntil = 0;

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== "your_gemini_api_key_here");
}

function getModel() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "your_gemini_api_key_here") {
    throw new Error("GEMINI_API_KEY is not set");
  }
  const modelName = process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
  const genAI = new GoogleGenerativeAI(apiKey);
  return genAI.getGenerativeModel({ model: modelName });
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("```")) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
  }
  return trimmed;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms)
    ),
  ]);
}

/**
 * Calls Gemini expecting JSON matching `schema`.
 * Retries once on JSON/Zod validation failure, but fails fast on HTTP/timeout errors.
 */
export async function generateValidatedJson<T>(options: {
  systemInstruction: string;
  userPrompt: string;
  schema: z.ZodType<T>;
}): Promise<T> {
  if (Date.now() < geminiCooldownUntil) {
    throw new Error("Gemini temporarily in cooldown after recent 503/timeout");
  }

  const model = getModel();
  let lastError: unknown;

  for (let attempt = 0; attempt < 2; attempt++) {
    const prompt =
      attempt === 0
        ? options.userPrompt
        : `${options.userPrompt}\n\nIMPORTANT: Your previous response failed JSON/schema validation (${String(
            lastError
          )}). Return ONLY valid JSON matching the exact required schema, with no markdown fences or extra commentary.`;

    try {
      const result = await withTimeout(
        model.generateContent({
          systemInstruction: options.systemInstruction,
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.2,
          },
        }),
        4500,
        "Gemini generateContent"
      );
      const text = result.response.text();
      const parsed = JSON.parse(stripJsonFences(text));
      return options.schema.parse(parsed);
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (/503|404|401|403|timed out|fetch failed/i.test(msg)) {
        geminiCooldownUntil = Date.now() + 60_000;
        break;
      }
    }
  }

  throw new Error(
    `AI response failed validation after retry: ${
      lastError instanceof Error ? lastError.message : String(lastError)
    }`
  );
}

/**
 * Transcribes base64-encoded audio using Gemini multimodal audio input.
 */
export async function transcribeAudioWithGemini(
  audioBase64: string,
  mimeType: string,
  language: Language
): Promise<string> {
  const model = getModel();
  const langName = LANGUAGE_META[language].name;
  const cleanMimeType = mimeType.split(";")[0].trim() || "audio/webm";

  const result = await withTimeout(
    model.generateContent({
      contents: [
        {
          role: "user",
          parts: [
            {
              inlineData: {
                mimeType: cleanMimeType,
                data: audioBase64,
              },
            },
            {
              text: `Transcribe the spoken audio accurately. The speaker is likely using ${langName} (possibly mixed with English, Hindi, or Marathi). Return ONLY the verbatim transcript text with no quotes, labels, or commentary. If the audio is silent or unintelligible, return an empty string.`,
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.1,
      },
    }),
    12000,
    "Gemini transcribe"
  );

  return result.response.text().trim();
}
