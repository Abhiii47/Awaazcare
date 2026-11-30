import type { Metadata } from "next";
import Link from "next/link";
import { Mic, Stethoscope } from "lucide-react";
import "./globals.css";

export const metadata: Metadata = {
  title: "AwaazCare — Voice-First Patient Intake & Doctor Documentation",
  description:
    "Multilingual voice-first patient intake and structured clinical documentation prototype.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,400..700;1,9..144,400..600&family=IBM+Plex+Mono:wght@400;500;600&family=Inter:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans-ui min-h-full flex flex-col bg-[#F2EDE4] text-[#111827]">
        {/* Safety Banner */}
        <div
          role="banner"
          className="w-full bg-[#FFFBEB] border-b border-[#FDE68A] px-4 py-1.5 text-center font-mono-code text-[11px] text-[#92400E] flex items-center justify-center gap-2"
        >
          <span
            className="h-1.5 w-1.5 rounded-full bg-[#D97706] shrink-0"
            aria-hidden="true"
          />
          Synthetic data only · Not for clinical use
        </div>

        {/* Product Header */}
        <nav
          aria-label="Primary navigation"
          className="sticky top-0 z-30 w-full bg-[#F2EDE4]/95 backdrop-blur-sm border-b border-[#E5DFD5]"
        >
          <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between gap-4">
            <Link
              href="/"
              className="inline-flex items-center gap-2 hover:opacity-80 transition-opacity"
            >
              <span className="w-7 h-7 rounded-sm bg-[#0F766E] text-white flex items-center justify-center">
                <span className="font-mono-code text-[11px] font-bold">Aw</span>
              </span>
              <span className="font-editorial text-xl text-[#111827]">AwaazCare</span>
            </Link>

            <div className="hidden sm:flex items-center gap-1 font-mono-code text-[11px] text-[#6B7280] tracking-widest uppercase">
              EN&nbsp;·&nbsp;हिं&nbsp;·&nbsp;मरा&nbsp;·&nbsp;Hinglish
            </div>

            <div className="flex items-center gap-2">
              <Link
                href="/patient"
                className="inline-flex items-center gap-1.5 rounded-sm bg-[#FAF8F5] border border-[#D6CFC2] px-3 py-1.5 font-mono-code text-[11px] text-[#111827] hover:bg-[#E5DFD5] transition-colors"
              >
                <Mic className="w-3 h-3" aria-hidden="true" />
                Patient
              </Link>
              <Link
                href="/doctor"
                className="inline-flex items-center gap-1.5 rounded-sm bg-[#0F766E] px-3 py-1.5 font-mono-code text-[11px] text-white hover:bg-[#115E59] transition-colors"
              >
                <Stethoscope className="w-3 h-3" aria-hidden="true" />
                Clinician Workspace
              </Link>
            </div>
          </div>
        </nav>

        <div className="flex-1 flex flex-col">{children}</div>
      </body>
    </html>
  );
}
