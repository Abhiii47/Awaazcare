# AwaazCare

**Voice-first, multilingual patient intake and clinician documentation.**  
Patients speak naturally in any language; clinicians receive structured clinical summaries, urgent red-flag escalations, and diff-verified notes.

> **Disclaimer:** Synthetic data only. Not for clinical use. AwaazCare never diagnoses conditions or recommends treatments.

---

## Features

### Patient Intake (`/patient`)
- **Any-Language Support:** `Auto / Any` language detection plus English, हिंदी (Hindi), मराठी (Marathi), தமிழ் (Tamil), తెలుగు (Telugu), বাংলা (Bengali), ગુજરાતી (Gujarati), ಕನ್ನಡ (Kannada), മലയാളം (Malayalam), ਪੰਜਾਬੀ (Punjabi), اردو (Urdu), Español, Français, and العربية, including code-mixed speech such as Hinglish.
- **Voice & Wispr Flow Ready:** Real-time browser `SpeechRecognition` with `MediaRecorder` fallback, `Listen to question` audio playback, and a quick-focus `Wispr Flow` input strip.
- **Name, Age & 6 Clinical Pillars:** Captures Patient Name, Age/Sex, `Chief Complaint`, `Duration`, `Severity`, `Associated Symptoms`, `Medications`, and `Allergies` — either step-by-step or from a single free-form story.
- **Immediate Red-Flag Escalation:** Detects urgent symptoms (e.g., chest pain/tightness, shortness of breath, syncope, heavy bleeding), halts routine questions, displays emergency guidance (`112`), and pins the session to the top of the clinician queue.

### Clinician Workspace (`/doctor` & `/doctor/[id]`)
- **Live Triage Queue (`/doctor`):** Auto-syncs every 5 seconds (`LIVE · 5s`), prioritizing `Urgent` cases above `Needs Review` and `Verified`, with interactive KPI filters.
- **Structured Chart & Verbatim Quotes (`/doctor/[id]`):** Displays normalized clinical fields alongside the patient's `Patient's Own Words` quotes and `Read Aloud` playback.
- **Dictation Diff & Verification:** Dictate edits via mic or **Wispr Flow**, review an inline `- / +` diff, click `Accept draft`, and click `Sign & Verify`.
- **Export:** 1-click `Copy Note` and clean `Print / PDF` (`@media print`) export.

---

## Quick Start (Docker)

```bash
docker compose up --build
```

Open [http://localhost:3000](http://localhost:3000).  
The container starts with zero required configuration (`GEMINI_API_KEY` is optional) and includes two pre-seeded synthetic patients in `/doctor`.

To enable live Gemini extraction, transcription, and dictation diffs, create `.env.local` from `.env.example`:

```bash
cp .env.example .env.local
```

Set:
```env
GEMINI_API_KEY=your_key_here
GEMINI_MODEL=gemini-3.8-flash
```

---

## Local Development

```bash
npm install
npm run dev
```

### Verification Commands

```bash
npm run lint
npx tsc --noEmit
```

---

## Project Structure

```text
src/
├── app/
│   ├── page.tsx                  # Overview & workflow preview
│   ├── patient/page.tsx          # Multilingual voice intake
│   ├── doctor/page.tsx           # Live clinician triage queue
│   ├── doctor/[id]/page.tsx      # Clinical chart, dictation diff & sign-off
│   └── api/
│       ├── converse/route.ts     # Multilingual intake & red-flag detection
│       ├── transcribe/route.ts   # Audio transcription fallback
│       ├── dictate/route.ts      # Clinician dictation diff generator
│       └── sessions/             # In-memory session store & approval routes
└── lib/
    ├── schemas.ts                # Zod schemas & language metadata
    ├── gemini.ts                 # Gemini client with timeout & circuit breaker
    ├── demo-fallback.ts          # Deterministic offline/fallback extractor
    ├── speech.ts                 # Web Speech API, TTS & MediaRecorder helpers
    └── store.ts                  # Pre-seeded synthetic session store
```

---

## Free Hosting

- **Render (Docker Web Service — Recommended):** Connect this GitHub repository, choose **Docker**, set `PORT=3000` (and optional `GEMINI_API_KEY` / `GEMINI_MODEL`), and deploy on the Free tier for an HTTPS URL (required by browsers for microphone access) with persistent in-memory sessions while the container is awake.
- **Vercel (Hobby Tier):** Import the GitHub repository and add `GEMINI_API_KEY` / `GEMINI_MODEL` in Environment Variables (note: serverless functions do not share in-memory session state across cold starts).

---

## Idea Deck

- [AwaazCare_Idea_Deck.pdf](https://raw.githubusercontent.com/Abhiii47/Awaazcare/main/AwaazCare_Idea_Deck.pdf)
