"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ChevronRight,
  RefreshCw,
  Plus,
} from "lucide-react";
import {
  getLanguageMeta,
  type PatientSession,
  type SessionStatus,
} from "@/lib/schemas";

function StatusPill({ status }: { status: SessionStatus }) {
  switch (status) {
    case "urgent":
      return (
        <span className="inline-flex items-center gap-1 rounded-sm bg-[#FEF2F2] border border-[#FECACA] px-2 py-0.5 font-mono-code text-[10px] font-bold text-[#B91C1C] uppercase tracking-wider">
          <AlertTriangle className="w-3 h-3" aria-hidden="true" />
          Urgent
        </span>
      );
    case "needs_review":
      return (
        <span className="inline-flex items-center gap-1 rounded-sm bg-[#FFFBEB] border border-[#FDE68A] px-2 py-0.5 font-mono-code text-[10px] text-[#D97706] uppercase tracking-wider">
          <Clock className="w-3 h-3" aria-hidden="true" />
          Review
        </span>
      );
    case "approved":
      return (
        <span className="inline-flex items-center gap-1 rounded-sm bg-[#ECFDF5] border border-[#A7F3D0] px-2 py-0.5 font-mono-code text-[10px] text-[#15803D] uppercase tracking-wider">
          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
          Verified
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-sm bg-[#FAF8F5] border border-[#E5DFD5] px-2 py-0.5 font-mono-code text-[10px] text-[#6B7280] uppercase tracking-wider">
          In progress
        </span>
      );
  }
}

export default function DoctorListPage() {
  const [sessions, setSessions] = useState<PatientSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<SessionStatus | "all">("all");
  const [lastUpdated, setLastUpdated] = useState<string>("");

  async function loadSessions(silent = false) {
    if (!silent) setLoading(true);
    try {
      const res = await fetch("/api/sessions", { cache: "no-store" });
      const data = await res.json();
      setSessions(data.sessions ?? []);
      setLastUpdated(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/sessions", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (active) {
          setSessions(data.sessions ?? []);
          setLastUpdated(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
        }
      })
      .finally(() => { if (active) setLoading(false); });

    const interval = setInterval(() => {
      if (active) loadSessions(true);
    }, 5000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  const urgent = sessions.filter((s) => s.status === "urgent");
  const needsReview = sessions.filter((s) => s.status === "needs_review");
  const approved = sessions.filter((s) => s.status === "approved");

  const filtered =
    filterStatus === "all"
      ? sessions
      : sessions.filter((s) => s.status === filterStatus);

  // Sort: urgent first, then needs_review, then others
  const sorted = [...filtered].sort((a, b) => {
    const order: Record<string, number> = { urgent: 0, needs_review: 1, approved: 2, in_progress: 3 };
    return (order[a.status] ?? 9) - (order[b.status] ?? 9);
  });

  const kpiCells = [
    { label: "Urgent", count: urgent.length, status: "urgent" as SessionStatus, color: "text-[#B91C1C]", border: "border-[#FECACA]" },
    { label: "Needs Review", count: needsReview.length, status: "needs_review" as SessionStatus, color: "text-[#D97706]", border: "border-[#FDE68A]" },
    { label: "Verified", count: approved.length, status: "approved" as SessionStatus, color: "text-[#15803D]", border: "border-[#A7F3D0]" },
    { label: "Total", count: sessions.length, status: "all" as SessionStatus | "all", color: "text-[#111827]", border: "border-[#E5DFD5]" },
  ];

  return (
    <main className="flex-1 bg-[#F2EDE4] text-[#111827]">

      {/* ── PAGE HEADER ──────────────────────────────────── */}
      <div className="border-b border-[#E5DFD5] bg-[#FFFFFF] px-6 py-6">
        <div className="max-w-5xl mx-auto flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="font-mono-code text-[11px] text-[#6B7280] tracking-widest uppercase mb-1">
              Clinician Workspace
            </p>
            <h1 className="font-editorial text-4xl text-[#111827]">
              Triage Queue
            </h1>
            <p className="mt-1 text-sm text-[#4B5563] max-w-lg">
              Urgent red-flag cases are prioritized first. Review, dictate edits, and approve verified notes.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span
              className="hidden sm:inline-flex items-center gap-1.5 rounded-sm bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-2 font-mono-code text-[10px] text-[#15803D]"
              title={lastUpdated ? `Last synced at ${lastUpdated}` : "Auto-syncing every 5s"}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#15803D] animate-pulse" aria-hidden="true" />
              LIVE · 5s
            </span>
            <button
              type="button"
              onClick={() => loadSessions(false)}
              className="inline-flex items-center gap-1.5 rounded-sm bg-[#FAF8F5] border border-[#D6CFC2] px-3 py-2 font-mono-code text-[11px] text-[#4B5563] hover:bg-[#E5DFD5] transition-colors"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              Refresh
            </button>
            <Link
              href="/patient"
              className="inline-flex items-center gap-1.5 rounded-sm bg-[#0F766E] px-3 py-2 font-mono-code text-[11px] text-white hover:bg-[#115E59] transition-colors"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              New Intake
            </Link>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-8">

        {/* ── KPI STRIP ────────────────────────────────────── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-[#E5DFD5] border border-[#E5DFD5] bg-[#FFFFFF] rounded-xs mb-8">
          {kpiCells.map((cell) => (
            <button
              key={cell.label}
              type="button"
              onClick={() => setFilterStatus(cell.status as SessionStatus | "all")}
              className={`px-5 py-4 text-left transition-colors hover:bg-[#FAF8F5] ${
                filterStatus === cell.status ? "bg-[#FAF8F5]" : ""
              }`}
            >
              <p className={`font-editorial text-4xl tabular-nums ${cell.color}`}>
                {cell.count}
              </p>
              <p className="font-mono-code text-[10px] text-[#6B7280] uppercase tracking-widest mt-1">
                {cell.label}
              </p>
            </button>
          ))}
        </div>

        {/* ── TABLE HEADER ─────────────────────────────────── */}
        <div className="hidden sm:grid grid-cols-12 gap-4 px-4 pb-2 border-b border-[#E5DFD5]">
          <div className="col-span-4 font-mono-code text-[10px] text-[#9CA3AF] uppercase tracking-widest">Patient</div>
          <div className="col-span-5 font-mono-code text-[10px] text-[#9CA3AF] uppercase tracking-widest">Chief Complaint</div>
          <div className="col-span-2 font-mono-code text-[10px] text-[#9CA3AF] uppercase tracking-widest">Status</div>
          <div className="col-span-1" />
        </div>

        {/* ── ROWS ─────────────────────────────────────────── */}
        {loading && sessions.length === 0 ? (
          <div className="bg-[#FFFFFF] border border-[#E5DFD5] rounded-xs p-10 text-center font-mono-code text-[11px] text-[#9CA3AF]">
            Loading patient sessions…
          </div>
        ) : sorted.length === 0 ? (
          <div className="bg-[#FFFFFF] border border-[#E5DFD5] rounded-xs p-10 text-center font-mono-code text-[11px] text-[#9CA3AF]">
            No sessions match this filter.
          </div>
        ) : (
          <div className="border border-[#E5DFD5] rounded-xs overflow-hidden divide-y divide-[#E5DFD5]">
            {sorted.map((session) => (
              <Link
                key={session.id}
                href={`/doctor/${session.id}`}
                className={`flex sm:grid sm:grid-cols-12 sm:gap-4 items-start sm:items-center px-4 py-4 transition-colors hover:bg-[#FAF8F5] ${
                  session.status === "urgent"
                    ? "bg-[#FEF2F2]/50 border-l-4 border-l-[#B91C1C]"
                    : "bg-[#FFFFFF]"
                }`}
              >
                {/* Patient info */}
                <div className="col-span-4 flex items-start gap-3 min-w-0 flex-1">
                  <span
                    className={`mt-1 w-2 h-2 rounded-full shrink-0 ${
                      session.status === "urgent"
                        ? "bg-[#B91C1C]"
                        : session.status === "needs_review"
                        ? "bg-[#D97706]"
                        : "bg-[#15803D]"
                    }`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="font-semibold text-[#111827] text-sm truncate">
                      {session.patientName}
                    </p>
                    <p className="font-mono-code text-[10px] text-[#6B7280] mt-0.5">
                      {session.ageLabel}&nbsp;·&nbsp;
                      {getLanguageMeta(session.language).label}
                    </p>
                  </div>
                </div>

                {/* Chief complaint + red flags */}
                <div className="col-span-5 min-w-0 pl-5 sm:pl-0">
                  <p className="text-sm text-[#111827] leading-snug truncate">
                    {session.summary.chief_complaint ?? (
                      <span className="text-[#D97706] font-mono-code text-[11px]">Not provided</span>
                    )}
                    {session.summary.duration ? (
                      <span className="text-[#6B7280]">&nbsp;· {session.summary.duration}</span>
                    ) : null}
                  </p>
                  {session.summary.red_flags.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {session.summary.red_flags.map((flag, i) => (
                        <span
                          key={i}
                          className="inline-flex items-center gap-1 rounded-sm bg-[#FEF2F2] border border-[#FECACA] px-1.5 py-0.5 font-mono-code text-[10px] text-[#B91C1C]"
                        >
                          <AlertTriangle className="w-2.5 h-2.5" aria-hidden="true" />
                          {flag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Status */}
                <div className="col-span-2 pl-5 sm:pl-0">
                  <StatusPill status={session.status} />
                </div>

                {/* Arrow */}
                <div className="col-span-1 flex justify-end">
                  <ChevronRight className="w-4 h-4 text-[#9CA3AF]" aria-hidden="true" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
