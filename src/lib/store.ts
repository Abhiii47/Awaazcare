import type { Language, PatientSession, SessionStatus, Summary } from "./schemas";

const globalForStore = globalThis as unknown as {
  __awaazcareSessions?: Map<string, PatientSession>;
};

export function formatDraftFromSummary(summary: Summary): string {
  const lines = [
    `DRAFT — Intake Summary (Requires Clinician Verification)`,
    `Chief Complaint: ${summary.chief_complaint ?? "Not provided"}`,
    `Duration: ${summary.duration ?? "Not provided"}`,
    `Severity: ${summary.severity ?? "Not provided"}`,
    `Associated Symptoms: ${
      summary.associated_symptoms.length > 0
        ? summary.associated_symptoms.join(", ")
        : "Not provided"
    }`,
    `Current Medications: ${summary.medications ?? "Not provided"}`,
    `Allergies: ${summary.allergies ?? "Not provided"}`,
  ];
  if (summary.red_flags.length > 0) {
    lines.push(`Red Flags: ${summary.red_flags.join("; ")}`);
  }
  return lines.join("\n");
}

function createSeedSessions(): Map<string, PatientSession> {
  const now = Date.now();
  const map = new Map<string, PatientSession>();

  const routineSummary: Summary = {
    chief_complaint: "Fever with mild body ache and dry cough",
    duration: "2 days",
    severity: "Moderate (101°F measured at home)",
    associated_symptoms: ["Dry cough", "Fatigue", "Mild headache"],
    medications: null,
    allergies: null,
    original_phrases: [
      "Do din se bukhar aur thodi khansi hai",
      "Body mein dard bhi lag raha hai",
    ],
    missing_fields: ["medications", "allergies"],
    red_flags: [],
    urgent: false,
  };

  map.set("session-routine-1", {
    id: "session-routine-1",
    patientName: "Aarav Sharma (Synthetic)",
    ageLabel: "34y · Male",
    language: "hi",
    status: "needs_review",
    createdAt: new Date(now - 45 * 60 * 1000).toISOString(),
    updatedAt: new Date(now - 42 * 60 * 1000).toISOString(),
    summary: routineSummary,
    transcript: [
      {
        role: "assistant",
        text: "नमस्ते, आज आपको क्या परेशानी हो रही है?",
        timestamp: new Date(now - 45 * 60 * 1000).toISOString(),
      },
      {
        role: "patient",
        text: "Do din se bukhar aur thodi khansi hai. Body mein dard bhi lag raha hai.",
        timestamp: new Date(now - 44 * 60 * 1000).toISOString(),
      },
      {
        role: "assistant",
        text: "क्या आपने बुखार मापा है? यह कितना तेज़ लग रहा है?",
        timestamp: new Date(now - 43 * 60 * 1000).toISOString(),
      },
      {
        role: "patient",
        text: "Subah 101 degree tha, aur halka sar dard bhi hai.",
        timestamp: new Date(now - 42 * 60 * 1000).toISOString(),
      },
    ],
    draftNote: formatDraftFromSummary(routineSummary),
    approvedNote: null,
    approvedAt: null,
  });

  const urgentSummary: Summary = {
    chief_complaint: "Central chest pain / tightness",
    duration: "Started 45 minutes ago",
    severity: "Severe (7/10)",
    associated_symptoms: ["Shortness of breath", "Mild sweating"],
    medications: "Amlodipine 5mg daily",
    allergies: null,
    original_phrases: [
      "Mujhe seene mein dard ho raha hai",
      "Thoda saans phool raha hai aur paseena aa raha hai",
    ],
    missing_fields: ["allergies"],
    red_flags: [
      "Chest pain (seene mein dard)",
      "Shortness of breath with diaphoresis",
    ],
    urgent: true,
  };

  map.set("session-urgent-2", {
    id: "session-urgent-2",
    patientName: "Meera Deshmukh (Synthetic)",
    ageLabel: "58y · Female",
    language: "hi",
    status: "urgent",
    createdAt: new Date(now - 12 * 60 * 1000).toISOString(),
    updatedAt: new Date(now - 10 * 60 * 1000).toISOString(),
    summary: urgentSummary,
    transcript: [
      {
        role: "assistant",
        text: "नमस्ते, आज आपको क्या तकलीफ़ हो रही है?",
        timestamp: new Date(now - 12 * 60 * 1000).toISOString(),
      },
      {
        role: "patient",
        text: "Mujhe seene mein dard ho raha hai, 45 minute se. Thoda saans phool raha hai aur paseena aa raha hai.",
        timestamp: new Date(now - 11 * 60 * 1000).toISOString(),
      },
    ],
    draftNote: formatDraftFromSummary(urgentSummary),
    approvedNote: null,
    approvedAt: null,
  });

  return map;
}

function getStore(): Map<string, PatientSession> {
  if (!globalForStore.__awaazcareSessions) {
    globalForStore.__awaazcareSessions = createSeedSessions();
  }
  return globalForStore.__awaazcareSessions;
}

export function listSessions(): PatientSession[] {
  const sessions = Array.from(getStore().values());
  const priority: Record<SessionStatus, number> = {
    urgent: 0,
    needs_review: 1,
    in_progress: 2,
    approved: 3,
  };
  return sessions.sort((a, b) => {
    const pDiff = priority[a.status] - priority[b.status];
    if (pDiff !== 0) return pDiff;
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });
}

export function getSession(id: string): PatientSession | undefined {
  return getStore().get(id);
}

export function createEmptySummary(): Summary {
  return {
    chief_complaint: null,
    duration: null,
    severity: null,
    associated_symptoms: [],
    medications: null,
    allergies: null,
    original_phrases: [],
    missing_fields: [
      "chief_complaint",
      "duration",
      "severity",
      "associated_symptoms",
      "medications",
      "allergies",
    ],
    red_flags: [],
    urgent: false,
  };
}

export function getOrCreateSession(
  id: string,
  language: Language = "en"
): PatientSession {
  const store = getStore();
  const existing = store.get(id);
  if (existing) return existing;

  const count = store.size + 1;
  const nowIso = new Date().toISOString();
  const emptySummary = createEmptySummary();
  const created: PatientSession = {
    id,
    patientName: `Walk-in Patient #${count} (Synthetic)`,
    ageLabel: "Adult · Intake",
    language,
    status: "in_progress",
    createdAt: nowIso,
    updatedAt: nowIso,
    summary: emptySummary,
    transcript: [],
    draftNote: formatDraftFromSummary(emptySummary),
    approvedNote: null,
    approvedAt: null,
  };
  store.set(id, created);
  return created;
}

export function saveSession(session: PatientSession): PatientSession {
  const store = getStore();
  store.set(session.id, session);
  return session;
}
