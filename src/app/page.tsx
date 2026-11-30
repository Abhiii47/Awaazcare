import Link from "next/link";
import {
  Mic,
  Stethoscope,
  ArrowRight,
  ShieldCheck,
  AlertTriangle,
  Volume2,
  CheckCircle2,
} from "lucide-react";

export default function HomePage() {
  return (
    <main className="flex-1 flex flex-col justify-center px-6 py-10 sm:py-16 bg-[#F2EDE4]">
      <div className="w-full max-w-6xl mx-auto">

        {/* ── HERO GRID ───────────────────────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-start">

          {/* Left: Editorial Hero */}
          <div className="lg:col-span-7 space-y-10">

            <header className="space-y-4">
              <div className="font-mono-code text-[11px] tracking-[0.14em] uppercase text-[#0F766E] flex items-center gap-2">
                <span className="w-4 h-px bg-[#0F766E]" />
                Multilingual · Voice-first · Clinical
              </div>

              <h1 className="font-editorial text-5xl sm:text-6xl lg:text-[64px] leading-[1.05] text-[#111827] text-balance">
                Patients speak naturally.{" "}
                <span className="italic text-[#0F766E]">Doctors get verified</span>{" "}
                clinical notes.
              </h1>

              <p className="text-[#4B5563] text-lg leading-relaxed max-w-xl">
                AwaazCare turns multilingual voice conversations into structured intake
                summaries — escalating red flags immediately and keeping doctors in full
                control of every note.
              </p>

              <div className="flex flex-wrap items-center gap-3 font-mono-code text-[11px] text-[#6B7280]">
                {["English", "हिंदी", "मराठी", "Hinglish"].map((lang) => (
                  <span
                    key={lang}
                    className="bg-[#FAF8F5] border border-[#D6CFC2] rounded-sm px-2.5 py-1"
                  >
                    {lang}
                  </span>
                ))}
              </div>
            </header>

            {/* Two hairline action rows */}
            <div className="border-t border-[#E5DFD5]">
              <Link
                href="/patient"
                className="group flex items-center justify-between py-5 border-b border-[#E5DFD5] hover:bg-[#FAF8F5] px-1 transition-colors"
              >
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-sm bg-[#0F766E] text-white flex items-center justify-center shrink-0">
                    <Mic className="w-4.5 h-4.5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="font-semibold text-[#111827] text-base">Patient</p>
                    <p className="font-mono-code text-[11px] text-[#6B7280] mt-0.5">
                      Voice intake in EN · हिं · मरा · Hinglish
                    </p>
                  </div>
                </div>
                <ArrowRight
                  className="w-5 h-5 text-[#0F766E] group-hover:translate-x-1 transition-transform"
                  aria-hidden="true"
                />
              </Link>

              <Link
                href="/doctor"
                className="group flex items-center justify-between py-5 border-b border-[#E5DFD5] hover:bg-[#FAF8F5] px-1 transition-colors"
              >
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-sm bg-[#111827] text-white flex items-center justify-center shrink-0">
                    <Stethoscope className="w-4.5 h-4.5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="font-semibold text-[#111827] text-base">Clinician Workspace</p>
                    <p className="font-mono-code text-[11px] text-[#6B7280] mt-0.5">
                      Triage queue · Dictation diff · Sign & verify
                    </p>
                  </div>
                </div>
                <ArrowRight
                  className="w-5 h-5 text-[#111827] group-hover:translate-x-1 transition-transform"
                  aria-hidden="true"
                />
              </Link>
            </div>

            {/* Safety note */}
            <div className="inline-flex items-center gap-2 font-mono-code text-[11px] text-[#6B7280]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#0F766E]" />
              Never diagnoses · Only captures symptoms · Escalates red flags
            </div>
          </div>

          {/* Right: Workflow Preview */}
          <aside
            aria-label="AwaazCare workflow preview"
            className="lg:col-span-5 bg-[#FFFFFF] border border-[#E5DFD5] rounded-xs overflow-hidden"
          >
            <div className="border-b border-[#E5DFD5] px-5 py-3.5 flex items-center justify-between">
              <span className="font-mono-code text-[11px] text-[#6B7280] tracking-widest uppercase">
                How a 2-min intake works
              </span>
              <span className="font-mono-code text-[10px] bg-[#ECFDF5] text-[#15803D] border border-[#A7F3D0] rounded-sm px-2 py-0.5">
                WORKFLOW
              </span>
            </div>

            <div className="p-5 space-y-4">
              {/* Step 1: Patient speaks */}
              <div className="bg-[#FAF8F5] border border-[#E5DFD5] rounded-xs p-4">
                <div className="flex items-center gap-2 font-mono-code text-[11px] text-[#0F766E] mb-2">
                  <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                  STEP 01 · PATIENT SPEAKS (Hinglish)
                </div>
                <p className="font-editorial text-lg italic text-[#111827]">
                  &ldquo;Kal se fever hai, but aaj headache bhi start hua.&rdquo;
                </p>
                <div className="mt-2 flex items-center gap-1.5">
                  <Volume2 className="w-3 h-3 text-[#6B7280]" aria-hidden="true" />
                  <span className="font-mono-code text-[10px] text-[#6B7280]">
                    Streamed via browser SpeechRecognition + Wispr Flow
                  </span>
                </div>
              </div>

              {/* Step 2: AI routing */}
              <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-xs p-4">
                <div className="flex items-center gap-2 font-mono-code text-[11px] text-[#B91C1C] mb-2">
                  <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                  STEP 02 · RED-FLAG ESCALATION
                </div>
                <p className="text-sm text-[#991B1B] leading-relaxed">
                  Chest pain or breathlessness stops routine intake immediately and
                  surfaces at the top of the clinician&apos;s queue.
                </p>
              </div>

              {/* Step 3: Diff */}
              <div className="bg-[#FAF8F5] border border-[#E5DFD5] rounded-xs p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono-code text-[11px] text-[#111827] uppercase tracking-widest">
                    STEP 03 · DOCTOR DICTATION DIFF
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono-code text-[10px] bg-[#FFFBEB] text-[#D97706] border border-[#FDE68A] rounded-sm px-1.5 py-0.5">
                      DRAFT
                    </span>
                    <span className="text-[#D6CFC2] text-xs">→</span>
                    <span className="inline-flex items-center gap-0.5 font-mono-code text-[10px] bg-[#15803D] text-white rounded-sm px-1.5 py-0.5">
                      <CheckCircle2 className="w-2.5 h-2.5" aria-hidden="true" />
                      VERIFIED
                    </span>
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="font-mono-code text-xs bg-[#FEF2F2] border-l-2 border-[#B91C1C] px-3 py-1.5 text-[#B91C1C] line-through">
                    - Headache duration: Not provided
                  </div>
                  <div className="font-mono-code text-xs bg-[#ECFDF5] border-l-2 border-[#15803D] px-3 py-1.5 text-[#15803D]">
                    + Headache duration: 1 day (since morning)
                  </div>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}
