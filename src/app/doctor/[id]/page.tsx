"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  AlertTriangle,
  Volume2,
  Mic,
  Square,
  Send,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  FileEdit,
  Quote,
  Copy,
  Check,
  Printer,
} from "lucide-react";
import {
  getLanguageMeta,
  type PatientSession,
  type ProposedEdit,
} from "@/lib/schemas";
import {
  blobToBase64,
  getSupportedAudioMimeType,
  speakText,
  startLiveSpeechRecognition,
  stopSpeaking,
} from "@/lib/speech";

function MissingChip() {
  return (
    <span className="inline-flex items-center rounded-sm bg-[#FFFBEB] border border-[#FDE68A] px-2 py-0.5 font-mono-code text-[10px] text-[#D97706]">
      Not provided
    </span>
  );
}

export default function DoctorDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);

  const [session, setSession] = useState<PatientSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [draftNote, setDraftNote] = useState("");
  const [dictationText, setDictationText] = useState("");
  const [dictating, setDictating] = useState(false);
  const [recordingDictation, setRecordingDictation] = useState(false);
  const [proposedEdit, setProposedEdit] = useState<ProposedEdit | null>(null);
  const [approving, setApproving] = useState(false);
  const [copiedNote, setCopiedNote] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const speechRecRef = useRef<{ stop: () => void } | null>(null);
  const liveDictationRef = useRef("");

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const res = await fetch(`/api/sessions/${id}`, { cache: "no-store" });
        if (!res.ok) {
          if (active) setErrorMsg("Patient session not found.");
          return;
        }
        const data = await res.json();
        if (active) {
          setSession(data.session);
          setDraftNote(data.session.draftNote);
        }
      } catch {
        if (active) setErrorMsg("Failed to load patient session.");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
      stopSpeaking();
    };
  }, [id]);

  function handleReadAloud() {
    if (!session) return;
    const s = session.summary;
    const parts = [
      `Patient ${session.patientName}.`,
      s.urgent
        ? `Urgent red flags: ${s.red_flags.join(", ")}.`
        : "No urgent red flags reported.",
      `Chief complaint: ${s.chief_complaint ?? "Not provided"}.`,
      `Duration: ${s.duration ?? "Not provided"}.`,
      `Severity: ${s.severity ?? "Not provided"}.`,
      `Associated symptoms: ${s.associated_symptoms.length > 0
        ? s.associated_symptoms.join(", ")
        : "Not provided"
      }.`,
      `Medications: ${s.medications ?? "Not provided"}.`,
      `Allergies: ${s.allergies ?? "Not provided"}.`,
    ];
    speakText(parts.join(" "), "en");
  }

  async function submitDictation(text: string) {
    const trimmed = text.trim();
    if (!trimmed || !session) return;
    setErrorMsg(null);
    setDictating(true);
    try {
      const res = await fetch("/api/dictate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: session.id, dictationText: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to generate dictated edit.");
        return;
      }
      setProposedEdit(data.proposedEdit);
    } catch {
      setErrorMsg("Network error while processing dictation.");
    } finally {
      setDictating(false);
    }
  }

  async function toggleDictationMic() {
    if (recordingDictation) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
      setRecordingDictation(false);
      return;
    }

    setErrorMsg(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setErrorMsg("Microphone unavailable. Type your dictation instruction below.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = getSupportedAudioMimeType();
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        speechRecRef.current?.stop();
        speechRecRef.current = null;
        stream.getTracks().forEach((t) => t.stop());

        await new Promise((r) => setTimeout(r, 150));
        const recognized = liveDictationRef.current.trim();
        liveDictationRef.current = "";
        if (recognized) {
          setDictationText(recognized);
          await submitDictation(recognized);
          return;
        }

        const blob = new Blob(chunksRef.current, { type: mimeType });
        if (blob.size < 100) return;

        setDictating(true);
        try {
          const base64 = await blobToBase64(blob);
          const res = await fetch("/api/transcribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ audio: base64, mimeType, language: "en" }),
          });
          const data = await res.json();
          if (!res.ok || !data.text) {
            setErrorMsg(data.error || "Could not transcribe dictation. Type your edit below.");
            setDictating(false);
            return;
          }
          setDictationText(data.text);
          await submitDictation(data.text);
        } catch {
          setErrorMsg("Audio upload failed. Type your edit below.");
          setDictating(false);
        }
      };

      liveDictationRef.current = "";
      speechRecRef.current = startLiveSpeechRecognition("en", {
        onTranscriptUpdate: (text) => {
          liveDictationRef.current = text;
          setDictationText(text);
        },
      });

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecordingDictation(true);
    } catch {
      setErrorMsg("Microphone permission denied. Type your dictation instruction below.");
    }
  }

  function handleAcceptDraft() {
    if (!proposedEdit) return;
    setDraftNote(proposedEdit.note_draft);
    setProposedEdit(null);
    setDictationText("");
  }

  async function handleApproveAndSave() {
    if (!session || !draftNote.trim()) return;
    setApproving(true);
    setErrorMsg(null);
    try {
      const cleanApproved = draftNote
        .replace(/^(?:AI\s+)?DRAFT\s*[—-]\s*Intake Summary.*\n?/i, "")
        .trim();
      const res = await fetch(`/api/sessions/${session.id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approvedNote: cleanApproved || draftNote.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to approve clinical note.");
        return;
      }
      setSession(data.session);
    } catch {
      setErrorMsg("Network error while approving note.");
    } finally {
      setApproving(false);
    }
  }

  if (loading) {
    return (
      <main className="flex-1 bg-[#F2EDE4] p-8 text-center font-mono-code text-[11px] text-[#6B7280]">
        Loading patient chart…
      </main>
    );
  }

  if (!session) {
    return (
      <main className="flex-1 bg-[#F2EDE4] p-8 text-center">
        <p className="text-[#4B5563] mb-4">{errorMsg || "Session not found."}</p>
        <Link href="/doctor" className="font-mono-code text-[11px] text-[#0F766E] underline">
          Back to queue
        </Link>
      </main>
    );
  }

  const s = session.summary;

  return (
    <main className="flex-1 bg-[#F2EDE4] text-[#111827]">

      {/* ── STICKY CHART HEADER ──────────────────────────── */}
      <div className="bg-[#FFFFFF] border-b border-[#E5DFD5] px-6 py-5">
        <div className="max-w-6xl mx-auto">
          <Link
            href="/doctor"
            className="inline-flex items-center gap-1.5 font-mono-code text-[11px] text-[#6B7280] hover:text-[#111827] mb-3 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Back to triage queue
          </Link>

          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2.5 mb-1">
                <h1 className="font-editorial text-3xl text-[#111827]">
                  {session.patientName}
                </h1>
                <span className="font-mono-code text-[11px] text-[#6B7280]">
                  {session.ageLabel}
                </span>
                <span className="font-mono-code text-[10px] bg-[#FAF8F5] border border-[#D6CFC2] rounded-sm px-2 py-0.5 text-[#4B5563]">
                  {getLanguageMeta(session.language).label}
                </span>
                {session.status === "approved" && (
                  <span className="inline-flex items-center gap-1 rounded-sm bg-[#ECFDF5] border border-[#A7F3D0] px-2 py-0.5 font-mono-code text-[10px] text-[#15803D] uppercase">
                    <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                    Verified
                  </span>
                )}
                {s.urgent && (
                  <span className="inline-flex items-center gap-1 rounded-sm bg-[#FEF2F2] border border-[#FECACA] px-2 py-0.5 font-mono-code text-[10px] text-[#B91C1C] uppercase">
                    <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                    Urgent
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-sm bg-[#FAF8F5] border border-[#D6CFC2] px-3 py-2 font-mono-code text-[11px] text-[#4B5563] hover:bg-[#E5DFD5] transition-colors"
              >
                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                Print / PDF
              </button>
              <button
                type="button"
                onClick={handleReadAloud}
                className="inline-flex items-center gap-1.5 rounded-sm bg-[#FAF8F5] border border-[#D6CFC2] px-3 py-2 font-mono-code text-[11px] text-[#4B5563] hover:bg-[#E5DFD5] transition-colors"
              >
                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                Read Aloud
              </button>
              <button
                type="button"
                onClick={toggleDictationMic}
                className={`inline-flex items-center gap-1.5 rounded-sm px-3 py-2 font-mono-code text-[11px] transition-colors ${recordingDictation
                  ? "bg-[#B91C1C] text-white hover:bg-[#991B1B]"
                  : "bg-[#0F766E] text-white hover:bg-[#115E59]"
                  }`}
              >
                {recordingDictation ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                    Stop dictation
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                    Dictate note
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-8">

        {/* Error notice */}
        {errorMsg && (
          <div
            role="alert"
            className="mb-6 bg-[#FFFBEB] border border-[#FDE68A] border-l-4 border-l-[#D97706] rounded-xs px-4 py-3 font-mono-code text-[11px] text-[#92400E]"
          >
            {errorMsg}
          </div>
        )}

        {/* ── TWO-COLUMN LAYOUT ───────────────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

          {/* LEFT: Structured Summary */}
          <section className="lg:col-span-5 space-y-5">

            {/* Red flags */}
            {s.red_flags.length > 0 && (
              <div className="bg-[#FEF2F2] border border-[#FECACA] border-l-4 border-l-[#B91C1C] rounded-xs p-5">
                <div className="flex items-center gap-2 font-mono-code text-[11px] text-[#B91C1C] uppercase tracking-widest mb-3">
                  <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                  Red Flags Detected
                </div>
                <div className="flex flex-wrap gap-2">
                  {s.red_flags.map((flag, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1 rounded-sm bg-[#B91C1C] px-2.5 py-1 font-mono-code text-[11px] text-white"
                    >
                      {flag}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Structured summary */}
            <div className="bg-[#FFFFFF] border border-[#E5DFD5] rounded-xs overflow-hidden">
              <div className="border-b border-[#E5DFD5] px-5 py-3">
                <span className="font-mono-code text-[11px] text-[#6B7280] uppercase tracking-widest">
                  Structured Intake Summary
                </span>
              </div>
              <dl className="divide-y divide-[#E5DFD5]">
                {[
                  { label: "Chief Complaint", value: s.chief_complaint },
                  { label: "Duration", value: s.duration },
                  { label: "Severity", value: s.severity },
                  { label: "Medications", value: s.medications },
                  { label: "Allergies", value: s.allergies },
                ].map(({ label, value }) => (
                  <div key={label} className="grid grid-cols-5 px-5 py-3 hover:bg-[#FAF8F5] transition-colors">
                    <dt className="col-span-2 font-mono-code text-[10px] text-[#9CA3AF] uppercase tracking-widest self-start pt-0.5">
                      {label}
                    </dt>
                    <dd className="col-span-3 text-sm text-[#111827]">
                      {value ?? <MissingChip />}
                    </dd>
                  </div>
                ))}

                {/* Associated symptoms */}
                <div className="grid grid-cols-5 px-5 py-3 hover:bg-[#FAF8F5] transition-colors">
                  <dt className="col-span-2 font-mono-code text-[10px] text-[#9CA3AF] uppercase tracking-widest self-start pt-0.5">
                    Symptoms
                  </dt>
                  <dd className="col-span-3 flex flex-wrap gap-1.5">
                    {s.associated_symptoms.length > 0 ? (
                      s.associated_symptoms.map((sym, idx) => (
                        <span
                          key={idx}
                          className="rounded-sm bg-[#FAF8F5] border border-[#D6CFC2] px-2 py-0.5 font-mono-code text-[10px] text-[#4B5563]"
                        >
                          {sym}
                        </span>
                      ))
                    ) : (
                      <MissingChip />
                    )}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Original verbatim phrases */}
            {s.original_phrases.length > 0 && (
              <div className="bg-[#FFFFFF] border border-[#E5DFD5] rounded-xs overflow-hidden">
                <div className="border-b border-[#E5DFD5] px-5 py-3 flex items-center gap-2">
                  <Quote className="w-3.5 h-3.5 text-[#0F766E]" aria-hidden="true" />
                  <span className="font-mono-code text-[11px] text-[#6B7280] uppercase tracking-widest">
                    Patient&apos;s Own Words
                  </span>
                </div>
                <ul className="divide-y divide-[#E5DFD5]">
                  {s.original_phrases.map((phrase, idx) => (
                    <li key={idx} className="px-5 py-3">
                      <p className="font-editorial text-lg italic text-[#111827] leading-snug">
                        &ldquo;{phrase}&rdquo;
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* RIGHT: Dictation + Diff + Note editor */}
          <section className="lg:col-span-7 space-y-5">

            {/* Dictation command bar */}
            <div className="bg-[#FFFFFF] border border-[#E5DFD5] rounded-xs overflow-hidden no-print">
              <div className="border-b border-[#E5DFD5] px-5 py-3 flex items-center justify-between gap-2">
                <label
                  htmlFor="dictation-input"
                  className="font-mono-code text-[11px] text-[#6B7280] uppercase tracking-widest"
                >
                  Dictate or type a note update
                </label>
                <span className="font-mono-code text-[10px] bg-[#FAF8F5] border border-[#D6CFC2] rounded-sm px-2 py-0.5 text-[#0F766E]">
                  Wispr Flow Ready
                </span>
              </div>
              <div className="p-4">
                <form
                  onSubmit={(e) => { e.preventDefault(); submitDictation(dictationText); }}
                  className="flex items-center gap-2"
                >
                  <input
                    id="dictation-input"
                    type="text"
                    value={dictationText}
                    onChange={(e) => setDictationText(e.target.value)}
                    placeholder='Type or dictate a clinical note update…'
                    disabled={dictating}
                    className="flex-1 bg-[#FAF8F5] border border-[#D6CFC2] rounded-sm px-3 py-2 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:outline-none focus:bg-white transition-colors"
                  />
                  <button
                    type="submit"
                    disabled={!dictationText.trim() || dictating}
                    className="inline-flex items-center gap-1.5 rounded-sm bg-[#111827] px-3 py-2 font-mono-code text-[11px] text-white hover:bg-[#1F2937] disabled:opacity-40 transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    {dictating ? "Drafting…" : "Generate diff"}
                  </button>
                </form>
              </div>
            </div>

            {/* Proposed DIFF */}
            {proposedEdit && (
              <div className="bg-[#FFFFFF] border border-[#FDE68A] border-l-4 border-l-[#D97706] rounded-xs overflow-hidden">
                <div className="border-b border-[#E5DFD5] px-5 py-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileEdit className="w-3.5 h-3.5 text-[#D97706]" aria-hidden="true" />
                    <span className="font-mono-code text-[11px] text-[#111827] uppercase tracking-widest">
                      Proposed Edit — {proposedEdit.field}
                    </span>
                  </div>
                  <span className="font-mono-code text-[10px] bg-[#FFFBEB] text-[#D97706] border border-[#FDE68A] rounded-sm px-2 py-0.5">
                    DRAFT
                  </span>
                </div>
                <div className="p-4 space-y-2">
                  <div className="font-mono-code text-xs bg-[#FEF2F2] border-l-2 border-[#B91C1C] px-3 py-2 text-[#B91C1C] line-through">
                    - {proposedEdit.old_value ?? "Not provided"}
                  </div>
                  <div className="font-mono-code text-xs bg-[#ECFDF5] border-l-2 border-[#15803D] px-3 py-2 text-[#15803D]">
                    + {proposedEdit.new_value}
                  </div>
                  <div className="flex items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={handleAcceptDraft}
                      className="inline-flex items-center gap-1.5 rounded-sm bg-[#15803D] px-3 py-1.5 font-mono-code text-[11px] text-white hover:bg-[#166534] transition-colors"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Accept draft
                    </button>
                    <button
                      type="button"
                      onClick={() => setProposedEdit(null)}
                      className="inline-flex items-center gap-1.5 rounded-sm bg-[#FAF8F5] border border-[#D6CFC2] px-3 py-1.5 font-mono-code text-[11px] text-[#4B5563] hover:bg-[#E5DFD5] transition-colors"
                    >
                      <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      Discard
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Note editor */}
            <div className="bg-[#FFFFFF] border border-[#E5DFD5] rounded-xs overflow-hidden">
              <div className="border-b border-[#E5DFD5] px-5 py-3 flex items-center justify-between">
                <span className="font-mono-code text-[11px] text-[#6B7280] uppercase tracking-widest">
                  Clinical Note Draft
                </span>
                <span className="font-mono-code text-[10px] bg-[#FFFBEB] text-[#D97706] border border-[#FDE68A] rounded-sm px-2 py-0.5">
                  UNVERIFIED DRAFT
                </span>
              </div>
              <div className="p-4">
                <textarea
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                  rows={10}
                  className="w-full bg-[#FAF8F5] border border-[#D6CFC2] rounded-sm p-4 font-mono-code text-xs text-[#111827] leading-relaxed focus:border-[#0F766E] focus:bg-white focus:outline-none transition-colors"
                />
              </div>
              <div className="border-t border-[#E5DFD5] px-5 py-3 flex items-center justify-between gap-3">
                <p className="font-mono-code text-[10px] text-[#9CA3AF]">
                  Drafts are unverified until explicitly approved and signed.
                </p>
                <button
                  type="button"
                  onClick={handleApproveAndSave}
                  disabled={approving || !draftNote.trim() || session.status === "approved"}
                  className={`inline-flex items-center gap-1.5 rounded-sm px-4 py-2 font-mono-code text-[11px] transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${session.status === "approved"
                    ? "bg-[#15803D] text-white"
                    : "bg-[#0F766E] text-white hover:bg-[#115E59]"
                    }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  {approving ? "Saving…" : session.status === "approved" ? "✓ Signed & Verified" : "Sign & Verify"}
                </button>
              </div>
            </div>

            {/* Verified note */}
            {session.approvedNote && (
              <div className="bg-[#ECFDF5] border border-[#A7F3D0] border-l-4 border-l-[#15803D] rounded-xs overflow-hidden">
                <div className="border-b border-[#A7F3D0] px-5 py-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                    <span className="font-mono-code text-[11px] text-[#15803D] uppercase tracking-widest">
                      Verified Clinical Note
                    </span>
                  </div>
                  <div className="flex items-center gap-2 no-print">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1 rounded-sm bg-white border border-[#A7F3D0] px-2.5 py-0.5 font-mono-code text-[10px] text-[#15803D] hover:bg-[#D1FAE5] transition-colors"
                    >
                      <Printer className="w-3 h-3" aria-hidden="true" />
                      PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (session.approvedNote && typeof navigator !== "undefined" && navigator.clipboard) {
                          navigator.clipboard.writeText(session.approvedNote);
                          setCopiedNote(true);
                          setTimeout(() => setCopiedNote(false), 2000);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-sm bg-white border border-[#A7F3D0] px-2.5 py-0.5 font-mono-code text-[10px] text-[#15803D] hover:bg-[#D1FAE5] transition-colors"
                    >
                      {copiedNote ? (
                        <>
                          <Check className="w-3 h-3" aria-hidden="true" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" aria-hidden="true" />
                          Copy Note
                        </>
                      )}
                    </button>
                    <span className="font-mono-code text-[10px] bg-[#15803D] text-white rounded-sm px-2 py-0.5">
                      SIGNED
                    </span>
                  </div>
                </div>
                <div className="p-4">
                  <pre className="whitespace-pre-wrap font-mono-code text-xs text-[#111827] leading-relaxed">
                    {session.approvedNote}
                  </pre>
                  {session.approvedAt && (
                    <p className="mt-3 font-mono-code text-[10px] text-[#15803D]">
                      Signed at {new Date(session.approvedAt).toLocaleString()}
                    </p>
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
