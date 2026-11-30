"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Mic,
  Square,
  Send,
  Volume2,
  AlertTriangle,
  CheckCircle2,
  MessageSquareText,
  RotateCcw,
} from "lucide-react";
import {
  getLanguageMeta,
  LANGUAGE_META,
  type ConverseResponse,
  type Language,
  type Summary,
} from "@/lib/schemas";
import {
  blobToBase64,
  getSupportedAudioMimeType,
  hasWebSpeechRecognition,
  speakText,
  startLiveSpeechRecognition,
  stopSpeaking,
} from "@/lib/speech";

type PatientState = "idle" | "listening" | "thinking" | "speaking";

interface ChatItem {
  role: "patient" | "assistant";
  text: string;
}

const INITIAL_PROMPTS: Record<string, string> = {
  auto: "Hello, I'm AwaazCare. Speak or type in any language—tell me what brings you in today.",
  en: "Hello, I'm AwaazCare. Tell me in your own words what brings you in today.",
  hi: "नमस्ते, मैं AwaazCare हूँ। कृपया अपने शब्दों में बताएं कि आज आपको क्या परेशानी हो रही है?",
  mr: "नमस्कार, मी AwaazCare आहे. कृपया तुमच्या शब्दांत सांगा की आज तुम्हाला काय त्रास होत आहे?",
  ta: "வணக்கம், நான் AwaazCare. இன்று உங்களுக்கு என்ன பிரச்சனை என்று உங்கள் சொந்த வார்த்தைகளில் சொல்லுங்கள்.",
  te: "నమస్కారం, నేను AwaazCare. ఈరోజు మీకు ఏ సమస్య ఉందో మీ మాటల్లో చెప్పండి.",
  bn: "নমস্কার, আমি AwaazCare। আজ আপনার কী সমস্যা হচ্ছে তা নিজের ভাষায় বলুন।",
  gu: "નમસ્તે, હું AwaazCare છું. આજે તમને શું તકલીફ છે તે તમારા શબ્દોમાં જણાવો.",
  kn: "ನಮಸ್ಕಾರ, ನಾನು AwaazCare. ಇಂದು ನಿಮಗೆ ಏನು ತೊಂದರೆಯಾಗುತ್ತಿದೆ ಎಂಬುದನ್ನು ನಿಮ್ಮದೇ ಮಾತಿನಲ್ಲಿ ತಿಳಿಸಿ.",
  es: "Hola, soy AwaazCare. Cuénteme con sus propias palabras qué le trae hoy por aquí.",
};

function getInitialPrompt(lang: string): string {
  return INITIAL_PROMPTS[lang] ?? INITIAL_PROMPTS.auto;
}

const STATE_LABELS: Record<PatientState, string> = {
  idle: "Tap the mic and speak",
  listening: "Listening… tap to stop",
  thinking: "Understanding your response…",
  speaking: "AwaazCare is speaking…",
};

export default function PatientPage() {
  const [patientName, setPatientName] = useState("");
  const [ageLabel, setAgeLabel] = useState("");
  const [language, setLanguage] = useState<Language>("auto");
  const [sessionId, setSessionId] = useState<string>(() =>
    typeof crypto !== "undefined" && crypto.randomUUID
      ? `pt-${crypto.randomUUID().slice(0, 8)}`
      : `pt-${Date.now()}`
  );
  const [uiState, setUiState] = useState<PatientState>("idle");
  const [currentQuestion, setCurrentQuestion] = useState<string>(
    INITIAL_PROMPTS.auto
  );
  const [transcript, setTranscript] = useState<ChatItem[]>([
    { role: "assistant", text: INITIAL_PROMPTS.auto },
  ]);
  const [showTranscript, setShowTranscript] = useState(false);
  const [textInput, setTextInput] = useState("");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [intakeComplete, setIntakeComplete] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [micDenied, setMicDenied] = useState(false);
  const [liveHeard, setLiveHeard] = useState("");

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const speechRecRef = useRef<{ stop: () => void } | null>(null);
  const liveHeardRef = useRef("");
  const textInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      stopSpeaking();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  function handleLanguageChange(nextLang: Language) {
    setLanguage(nextLang);
    if (transcript.length === 1 && transcript[0].role === "assistant") {
      const greeting = getInitialPrompt(nextLang);
      setCurrentQuestion(greeting);
      setTranscript([{ role: "assistant", text: greeting }]);
    }
  }

  function resetSession() {
    stopSpeaking();
    const newId =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? `pt-${crypto.randomUUID().slice(0, 8)}`
        : `pt-${Date.now()}`;
    const greeting = getInitialPrompt(language);
    setSessionId(newId);
    setUiState("idle");
    setCurrentQuestion(greeting);
    setTranscript([{ role: "assistant", text: greeting }]);
    setSummary(null);
    setIntakeComplete(false);
    setErrorMsg(null);
    setTextInput("");
    setLiveHeard("");
    liveHeardRef.current = "";
    setPatientName("");
    setAgeLabel("");
  }

  async function submitPatientText(userText: string) {
    const trimmed = userText.trim();
    if (!trimmed) return;

    setErrorMsg(null);
    setUiState("thinking");
    setTranscript((prev) => [...prev, { role: "patient", text: trimmed }]);

    try {
      const res = await fetch("/api/converse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          userText: trimmed,
          language,
          patientName: patientName.trim() || undefined,
          ageLabel: ageLabel.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Something went wrong. Please try again.");
        setUiState("idle");
        return;
      }

      const conv = data as ConverseResponse;
      setSummary(conv.summary);
      if (!patientName.trim() && conv.summary.patient_name) {
        setPatientName(conv.summary.patient_name);
      }
      if (!ageLabel.trim() && conv.summary.patient_age) {
        setAgeLabel(conv.summary.patient_age);
      }

      if (conv.summary.urgent) {
        setIntakeComplete(true);
        setUiState("idle");
        return;
      }

      if (conv.intake_complete || !conv.next_question) {
        setIntakeComplete(true);
        setUiState("idle");
        return;
      }

      setCurrentQuestion(conv.next_question);
      setTranscript((prev) => [
        ...prev,
        { role: "assistant", text: conv.next_question! },
      ]);

      setUiState("speaking");
      speakText(conv.next_question, conv.assistant_message_language || language, {
        onStart: () => setUiState("speaking"),
        onEnd: () => setUiState("idle"),
      });
    } catch {
      setErrorMsg("Network error. Please try typing or speaking again.");
      setUiState("idle");
    } finally {
      setUiState((prev) => (prev === "thinking" ? "idle" : prev));
    }
  }

  async function startMediaRecorderFallback() {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setMicDenied(true);
      setErrorMsg(
        "Microphone is not available in this browser. Please type your answer below."
      );
      setUiState("idle");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = getSupportedAudioMimeType();
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;

        const blob = new Blob(chunksRef.current, { type: mimeType });
        if (blob.size < 100) { setUiState("idle"); return; }
        setUiState("thinking");
        try {
          const base64 = await blobToBase64(blob);
          const res = await fetch("/api/transcribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ audio: base64, mimeType, language }),
          });
          const data = await res.json();
          if (!res.ok) {
            setErrorMsg(data.error || "Could not transcribe audio. Please type your response below.");
            setUiState("idle");
            return;
          }
          if (!data.text) {
            setErrorMsg("Did not catch that. Please try again or type below.");
            setUiState("idle");
            return;
          }
          await submitPatientText(data.text);
        } catch {
          setErrorMsg("Audio upload failed. Please type your response below.");
          setUiState("idle");
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setUiState("listening");
    } catch {
      setMicDenied(true);
      setErrorMsg("Microphone permission was denied. No problem—type your response below.");
      setUiState("idle");
    }
  }

  async function startRecording() {
    setErrorMsg(null);
    stopSpeaking();

    if (hasWebSpeechRecognition()) {
      liveHeardRef.current = "";
      setLiveHeard("");
      const rec = startLiveSpeechRecognition(language, {
        onTranscriptUpdate: (text) => {
          liveHeardRef.current = text;
          setLiveHeard(text);
        },
        onEnd: async (finalText) => {
          speechRecRef.current = null;
          setLiveHeard("");
          liveHeardRef.current = "";
          if (finalText) {
            await submitPatientText(finalText);
          } else {
            setUiState("idle");
          }
        },
        onError: (errCode) => {
          speechRecRef.current = null;
          setLiveHeard("");
          liveHeardRef.current = "";
          if (errCode === "not-allowed" || errCode === "service-not-allowed") {
            setMicDenied(true);
            setErrorMsg("Microphone permission was denied. No problem—type your response below.");
            setUiState("idle");
          } else if (errCode === "no-speech" || errCode === "aborted") {
            setErrorMsg("Did not catch that — tap the mic and speak again, or type below.");
            setUiState("idle");
          } else {
            startMediaRecorderFallback();
          }
        },
      });
      if (rec) {
        speechRecRef.current = rec;
        setUiState("listening");
        return;
      }
    }

    await startMediaRecorderFallback();
  }

  function stopRecording() {
    if (speechRecRef.current) { speechRecRef.current.stop(); return; }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
  }

  function handleMicClick() {
    if (intakeComplete) return;
    if (uiState === "listening") {
      stopRecording();
    } else if (uiState === "idle" || uiState === "speaking") {
      startRecording();
    }
  }

  function handleTextSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!textInput.trim() || uiState === "thinking" || intakeComplete) return;
    const val = textInput;
    setTextInput("");
    submitPatientText(val);
  }

  const isUrgent = Boolean(summary?.urgent);
  const qNum = Math.max(1, transcript.filter((t) => t.role === "assistant").length);

  return (
    <main className="flex-1 flex flex-col bg-[#F2EDE4] text-[#111827] px-4 py-8 sm:py-12">
      <div className="w-full max-w-2xl mx-auto flex-1 flex flex-col">

        {/* ── TOP BAR ─────────────────────────────────────── */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-8">
          {/* Language segmented control + More languages */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex flex-wrap bg-[#FAF8F5] border border-[#D6CFC2] p-0.5 rounded-sm"
              role="group"
              aria-label="Select language"
            >
              {(["auto", "en", "hi", "mr"] as const).map((lang) => {
                const active = language === lang;
                return (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => handleLanguageChange(lang)}
                    className={`px-3 py-1.5 rounded-sm font-mono-code text-[11px] transition-colors duration-150 ${active
                      ? "bg-[#0F766E] text-white"
                      : "text-[#4B5563] hover:text-[#111827]"
                      }`}
                  >
                    {getLanguageMeta(lang).nativeLabel}
                  </button>
                );
              })}
            </div>
            <select
              aria-label="More languages"
              value={["auto", "en", "hi", "mr"].includes(language) ? "" : language}
              onChange={(e) => {
                if (e.target.value) handleLanguageChange(e.target.value);
              }}
              className="rounded-sm bg-[#FAF8F5] border border-[#D6CFC2] px-2.5 py-1.5 font-mono-code text-[11px] text-[#4B5563] focus:border-[#0F766E] focus:outline-none"
            >
              <option value="">More languages…</option>
              {Object.entries(LANGUAGE_META)
                .filter(([code]) => !["auto", "en", "hi", "mr"].includes(code))
                .map(([code, meta]) => (
                  <option key={code} value={code}>
                    {meta.nativeLabel} ({meta.label})
                  </option>
                ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowTranscript((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-sm bg-[#FAF8F5] border border-[#D6CFC2] px-3 py-1.5 font-mono-code text-[11px] text-[#4B5563] hover:bg-[#E5DFD5] transition-colors"
            >
              <MessageSquareText className="w-3.5 h-3.5" aria-hidden="true" />
              {showTranscript ? "Hide log" : "Show log"}
            </button>
            <button
              type="button"
              onClick={resetSession}
              className="inline-flex items-center gap-1.5 rounded-sm bg-[#FAF8F5] border border-[#D6CFC2] px-3 py-1.5 font-mono-code text-[11px] text-[#4B5563] hover:bg-[#E5DFD5] transition-colors"
              title="Start new intake"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              New
            </button>
          </div>
        </div>

        {/* ── URGENT BANNER ───────────────────────────────── */}
        {isUrgent && (
          <div
            role="alert"
            className="mb-8 bg-[#FEF2F2] border-l-4 border-l-[#B91C1C] border border-[#FECACA] rounded-xs p-6"
          >
            <div className="flex items-start gap-4">
              <AlertTriangle className="w-6 h-6 text-[#B91C1C] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="font-editorial text-2xl text-[#991B1B]">
                  Urgent review flagged
                </h2>
                <p className="mt-2 text-[#991B1B] leading-relaxed">
                  Your answers will be reviewed urgently by the clinical team.
                  If this is an emergency, call <strong>112</strong> or go to the nearest hospital immediately.
                </p>
                <div className="mt-4">
                  <Link
                    href={`/doctor/${sessionId}`}
                    className="inline-flex items-center gap-2 rounded-sm bg-[#B91C1C] px-4 py-2 font-mono-code text-[11px] text-white hover:bg-[#991B1B] transition-colors"
                  >
                    Open in Clinician Queue
                  </Link>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── INTAKE COMPLETE BANNER ──────────────────────── */}
        {intakeComplete && !isUrgent && (
          <div
            role="status"
            className="mb-8 bg-[#ECFDF5] border border-[#A7F3D0] border-l-4 border-l-[#15803D] rounded-xs p-6 space-y-5"
          >
            <div className="flex items-start gap-4">
              <CheckCircle2 className="w-6 h-6 text-[#15803D] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="font-editorial text-2xl text-[#15803D]">
                  Thank you — your doctor will review this
                </h2>
                <p className="mt-1.5 text-[#166534]">
                  Your intake has been structured into a clinical record for your clinician.
                </p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <Link
                    href={`/doctor/${sessionId}`}
                    className="inline-flex items-center gap-2 rounded-sm bg-[#15803D] px-4 py-2 font-mono-code text-[11px] text-white hover:bg-[#166534] transition-colors"
                  >
                    View Doctor Summary
                  </Link>
                  <button
                    type="button"
                    onClick={resetSession}
                    className="inline-flex items-center gap-2 rounded-sm bg-[#FAF8F5] border border-[#D6CFC2] px-4 py-2 font-mono-code text-[11px] text-[#111827] hover:bg-[#E5DFD5] transition-colors"
                  >
                    Start another intake
                  </button>
                </div>
              </div>
            </div>

            {summary && (
              <div className="bg-white border border-[#A7F3D0] rounded-xs p-4">
                <p className="font-mono-code text-[10px] uppercase tracking-widest text-[#15803D] mb-2">
                  Structured Record Captured
                </p>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div><span className="font-mono-code text-[#6B7280]">Patient:</span> {patientName || summary.patient_name || "Walk-in Patient"} {ageLabel || summary.patient_age ? `(${ageLabel || summary.patient_age})` : ""}</div>
                  <div><span className="font-mono-code text-[#6B7280]">Complaint:</span> {summary.chief_complaint ?? "Not provided"}</div>
                  <div><span className="font-mono-code text-[#6B7280]">Duration:</span> {summary.duration ?? "Not provided"}</div>
                  <div><span className="font-mono-code text-[#6B7280]">Severity:</span> {summary.severity ?? "Not provided"}</div>
                  <div><span className="font-mono-code text-[#6B7280]">Symptoms:</span> {summary.associated_symptoms.join(", ") || "Not provided"}</div>
                  <div><span className="font-mono-code text-[#6B7280]">Meds:</span> {summary.medications ?? "Not provided"}</div>
                  <div className="sm:col-span-2"><span className="font-mono-code text-[#6B7280]">Allergies:</span> {summary.allergies ?? "Not provided"}</div>
                </dl>
              </div>
            )}
          </div>
        )}

        {/* ── MAIN INTAKE STAGE ───────────────────────────── */}
        {!intakeComplete && (
          <div className="flex-1 flex flex-col">

            {/* Patient Name & Age Row (optional — can also be spoken) */}
            <div className="mb-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                id="patient-name"
                name="patientName"
                type="text"
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                placeholder="Patient name (or say it)"
                className="sm:col-span-2 bg-[#FFFFFF] border border-[#D6CFC2] rounded-xs px-3 py-2 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:outline-none"
              />
              <input
                id="patient-age"
                name="ageLabel"
                type="text"
                value={ageLabel}
                onChange={(e) => setAgeLabel(e.target.value)}
                placeholder="Age / Sex (e.g. 34y · M)"
                className="bg-[#FFFFFF] border border-[#D6CFC2] rounded-xs px-3 py-2 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:outline-none"
              />
            </div>

            {/* 6-Field Clinical Intake Progress */}
            <div className="mb-4 grid grid-cols-3 sm:grid-cols-6 gap-1.5" aria-label="Intake fields progress">
              {(
                [
                  { key: "chief_complaint", label: "Complaint", done: Boolean(summary?.chief_complaint) },
                  { key: "duration", label: "Duration", done: Boolean(summary?.duration) },
                  { key: "severity", label: "Severity", done: Boolean(summary?.severity) },
                  { key: "associated_symptoms", label: "Symptoms", done: (summary?.associated_symptoms.length ?? 0) > 0 },
                  { key: "medications", label: "Meds", done: Boolean(summary?.medications) },
                  { key: "allergies", label: "Allergies", done: Boolean(summary?.allergies) },
                ] as const
              ).map((step) => (
                <div
                  key={step.key}
                  className={`flex items-center justify-center gap-1 rounded-sm border px-2 py-1 font-mono-code text-[10px] uppercase tracking-wider transition-colors ${step.done
                    ? "bg-[#ECFDF5] border-[#A7F3D0] text-[#15803D]"
                    : "bg-[#FAF8F5] border-[#E5DFD5] text-[#6B7280]"
                    }`}
                >
                  {step.done && <CheckCircle2 className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />}
                  <span>{step.label}</span>
                </div>
              ))}
            </div>

            {/* Question Card */}
            <div className="bg-[#FFFFFF] border border-[#E5DFD5] rounded-xs overflow-hidden">

              {/* Step label row */}
              <div className="border-b border-[#E5DFD5] px-6 py-3 flex items-center justify-between">
                <span className="font-mono-code text-[11px] text-[#0F766E] tracking-widest uppercase">
                  Question {qNum}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    speakText(currentQuestion, language, {
                      onStart: () => setUiState("speaking"),
                      onEnd: () => setUiState("idle"),
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-sm bg-[#FAF8F5] border border-[#D6CFC2] px-3 py-1.5 font-mono-code text-[11px] text-[#4B5563] hover:bg-[#E5DFD5] transition-colors"
                >
                  <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Listen to question
                </button>
              </div>

              {/* Question text */}
              <div className="px-8 py-8 sm:py-10 text-center">
                <p className="font-editorial text-3xl sm:text-4xl text-[#111827] leading-[1.3] text-balance mx-auto max-w-[36ch]">
                  {currentQuestion}
                </p>
              </div>

              {/* Voice stage */}
              <div className="border-t border-[#E5DFD5] bg-[#FAF8F5] px-6 py-8 flex flex-col items-center gap-5">

                {/* Mic button with pulse rings */}
                <div className="relative flex items-center justify-center">
                  {uiState === "listening" && (
                    <>
                      <span
                        aria-hidden="true"
                        className="absolute w-32 h-32 rounded-full border border-[#B91C1C]/30 animate-pulse-ring"
                      />
                      <span
                        aria-hidden="true"
                        className="absolute w-36 h-36 rounded-full border border-[#B91C1C]/15 animate-pulse-ring"
                        style={{ animationDelay: "0.3s" }}
                      />
                    </>
                  )}
                  {uiState === "speaking" && (
                    <span
                      aria-hidden="true"
                      className="absolute w-32 h-32 rounded-full border border-[#5EEAD4]/60 animate-pulse-ring"
                    />
                  )}

                  <button
                    type="button"
                    onClick={handleMicClick}
                    disabled={uiState === "thinking" || micDenied}
                    aria-label={uiState === "listening" ? "Stop recording" : "Start speaking"}
                    className={`relative z-10 w-20 h-20 rounded-full flex flex-col items-center justify-center gap-1 transition-colors duration-150 ease-out active:scale-95 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#0F766E] ${uiState === "listening"
                      ? "bg-[#B91C1C] text-white"
                      : uiState === "thinking"
                        ? "bg-[#E5DFD5] text-[#6B7280] cursor-wait"
                        : micDenied
                          ? "bg-[#E5DFD5] text-[#9CA3AF] cursor-not-allowed"
                          : "bg-[#0F766E] text-white hover:bg-[#115E59]"
                      }`}
                  >
                    {uiState === "listening" ? (
                      <>
                        <Square className="w-7 h-7 fill-current" aria-hidden="true" />
                        <span className="flex items-end gap-0.5 h-3" aria-hidden="true">
                          <span className="w-0.5 h-full bg-white rounded-full animate-eq-1" />
                          <span className="w-0.5 h-full bg-white rounded-full animate-eq-2" />
                          <span className="w-0.5 h-full bg-white rounded-full animate-eq-3" />
                        </span>
                      </>
                    ) : (
                      <Mic className="w-9 h-9" aria-hidden="true" />
                    )}
                  </button>
                </div>

                {/* State label */}
                <div
                  className={`inline-flex items-center gap-2 rounded-sm px-4 py-1.5 font-mono-code text-[11px] border ${uiState === "listening"
                    ? "bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]"
                    : uiState === "thinking"
                      ? "bg-[#FAF8F5] border-[#D6CFC2] text-[#6B7280]"
                      : uiState === "speaking"
                        ? "bg-[#ECFDF5] border-[#A7F3D0] text-[#15803D]"
                        : "bg-[#FFFFFF] border-[#E5DFD5] text-[#4B5563]"
                    }`}
                  aria-live="polite"
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${uiState === "listening"
                      ? "bg-[#B91C1C] animate-pulse"
                      : uiState === "thinking"
                        ? "bg-[#6B7280] animate-pulse"
                        : uiState === "speaking"
                          ? "bg-[#15803D] animate-pulse"
                          : "bg-[#0F766E]"
                      }`}
                    aria-hidden="true"
                  />
                  {STATE_LABELS[uiState]}
                </div>

                {/* Live heard */}
                {uiState === "listening" && liveHeard && (
                  <p className="max-w-lg text-center font-editorial text-lg italic text-[#111827] bg-white border border-[#D6CFC2] rounded-xs px-4 py-2">
                    &ldquo;{liveHeard}&rdquo;
                  </p>
                )}
              </div>
            </div>

            {/* Below-card area */}
            <div className="mt-5 space-y-3">

              {/* Error notice */}
              {errorMsg && (
                <div
                  role="alert"
                  className="w-full bg-[#FFFBEB] border border-[#FDE68A] border-l-4 border-l-[#D97706] rounded-xs px-4 py-3 font-mono-code text-[11px] text-[#92400E]"
                >
                  {errorMsg}
                </div>
              )}

              {/* Text input (Wispr Flow ready) */}
              <form
                onSubmit={handleTextSubmit}
                className="w-full flex items-center gap-2 bg-[#FFFFFF] border border-[#D6CFC2] rounded-xs px-3 py-2 focus-within:border-[#0F766E] focus-within:ring-1 focus-within:ring-[#0F766E] transition-all"
              >
                <button
                  type="button"
                  onClick={() => textInputRef.current?.focus()}
                  title="Click to focus input for Wispr Flow dictation"
                  className="hidden sm:inline-flex items-center gap-1 rounded-sm bg-[#FAF8F5] border border-[#D6CFC2] px-2 py-1 font-mono-code text-[10px] text-[#0F766E] hover:bg-[#E5DFD5] transition-colors shrink-0"
                >
                  Wispr Flow
                </button>
                <input
                  ref={textInputRef}
                  type="text"
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder="Speak or type in ANY language (English, हिंदी, मराठी, தமிழ், Hinglish…)…"
                  disabled={uiState === "thinking"}
                  className="flex-1 bg-transparent py-1.5 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!textInput.trim() || uiState === "thinking"}
                  className="inline-flex items-center gap-1.5 rounded-sm bg-[#0F766E] px-3 py-1.5 font-mono-code text-[11px] text-white hover:bg-[#115E59] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  Send
                </button>
              </form>
            </div>
          </div>
        )}

        {/* ── TRANSCRIPT DRAWER ───────────────────────────── */}
        {showTranscript && (
          <section
            aria-label="Conversation transcript"
            className="mt-6 bg-[#FFFFFF] border border-[#E5DFD5] rounded-xs overflow-hidden"
          >
            <div className="border-b border-[#E5DFD5] px-5 py-3">
              <span className="font-mono-code text-[11px] text-[#6B7280] uppercase tracking-widest">
                Conversation Log
              </span>
            </div>
            <div className="p-4 space-y-2 max-h-64 overflow-y-auto">
              {transcript.map((item, idx) => (
                <div
                  key={idx}
                  className={`flex flex-col ${item.role === "patient" ? "items-end" : "items-start"}`}
                >
                  <span className="font-mono-code text-[9px] uppercase tracking-widest text-[#9CA3AF] mb-1 px-1">
                    {item.role === "patient" ? "Patient" : "AwaazCare"}
                  </span>
                  <div
                    className={`max-w-[85%] rounded-xs px-4 py-2.5 text-sm leading-relaxed ${item.role === "patient"
                      ? "bg-[#0F766E] text-white"
                      : "bg-[#FAF8F5] border border-[#E5DFD5] text-[#111827]"
                      }`}
                  >
                    {item.text}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
