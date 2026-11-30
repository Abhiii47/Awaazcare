import {
  ConverseResponseSchema,
  getLanguageMeta,
  ProposedEditSchema,
  type ConverseResponse,
  type Language,
  type ProposedEdit,
  type Summary,
} from "./schemas";

const RED_FLAG_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  {
    pattern: /seene mein dard|chest pain|chest tightness|chhati/i,
    label: "Chest pain / tightness",
  },
  {
    pattern: /saans|shortness of breath|breathless|difficulty breathing/i,
    label: "Shortness of breath",
  },
  {
    pattern: /faint|unconscious|behosh|chakkar/i,
    label: "Syncope / loss of consciousness",
  },
  {
    pattern: /heavy bleeding|bleeding/i,
    label: "Significant bleeding",
  },
];

const FIELD_QUESTIONS: Record<
  "en" | "hi" | "mr",
  Record<
    "chief_complaint" | "duration" | "severity" | "associated_symptoms" | "medications" | "allergies",
    string
  >
> = {
  en: {
    chief_complaint: "Tell me in your own words what main symptom brings you in today.",
    duration: "When did this start, and has it been constant or coming and going?",
    severity: "How severe does it feel right now on a scale of 1 to 10 (mild, moderate, or severe)?",
    associated_symptoms: "Are you having any other symptoms along with this, like fever, cough, headache, or nausea?",
    medications: "Have you taken any medicines for this, or do you take any daily prescriptions?",
    allergies: "Do you have any known medication or food allergies?",
  },
  hi: {
    chief_complaint: "कृपया अपने शब्दों में बताएं कि आज आपको मुख्य परेशानी क्या है?",
    duration: "यह तकलीफ़ कब शुरू हुई, और क्या यह लगातार बनी हुई है?",
    severity: "1 से 10 के पैमाने पर अभी यह कितनी गंभीर महसूस हो रही है (हल्की, मध्यम या तेज़)?",
    associated_symptoms: "क्या इसके साथ बुखार, खांसी, सिरदर्द या कोई और लक्षण भी हैं?",
    medications: "क्या आपने इसके लिए कोई दवा ली है या कोई नियमित दवा चल रही है?",
    allergies: "क्या आपको किसी दवा से कोई एलर्जी है?",
  },
  mr: {
    chief_complaint: "कृपया तुमच्या शब्दांत सांगा की आज तुम्हाला मुख्य त्रास काय होत आहे?",
    duration: "हा त्रास कधी सुरू झाला आणि तो सतत आहे की अधूनमधून येतो?",
    severity: "१ ते १० च्या प्रमाणात हा त्रास आता किती तीव्र वाटतो (सौम्य, मध्यम की तीव्र)?",
    associated_symptoms: "यासोबत ताप, खोकला, डोकेदुखी किंवा इतर काही लक्षणे आहेत का?",
    medications: "तुम्ही यासाठी काही औषध घेतले आहे का किंवा नियमित औषधे सुरू आहेत का?",
    allergies: "तुम्हाला कोणत्याही औषधाची ॲलर्जी आहे का?",
  },
};

function computeMissingFields(summary: Summary): string[] {
  const missing: string[] = [];
  if (!summary.chief_complaint) missing.push("chief_complaint");
  if (!summary.duration) missing.push("duration");
  if (!summary.severity) missing.push("severity");
  if (summary.associated_symptoms.length === 0)
    missing.push("associated_symptoms");
  if (!summary.medications) missing.push("medications");
  if (!summary.allergies) missing.push("allergies");
  return missing;
}

export function buildDemoConverseResponse(options: {
  userText: string;
  language: Language;
  currentSummary: Summary;
  patientTurnCount: number;
}): ConverseResponse {
  const { userText, language, currentSummary, patientTurnCount } = options;
  const text = userText.trim();
  const lower = text.toLowerCase();

  const updatedPhrases = Array.from(
    new Set([...currentSummary.original_phrases, text])
  );

  const detectedFlags = RED_FLAG_PATTERNS.filter((r) => r.pattern.test(text)).map(
    (r) => r.label
  );
  const redFlags = Array.from(
    new Set([...currentSummary.red_flags, ...detectedFlags])
  );
  const isUrgent = currentSummary.urgent || redFlags.length > 0;

  let patientName = currentSummary.patient_name ?? null;
  let patientAge = currentSummary.patient_age ?? null;
  let chiefComplaint = currentSummary.chief_complaint;
  let duration = currentSummary.duration;
  let severity = currentSummary.severity;
  const symptoms = new Set(currentSummary.associated_symptoms);
  let medications = currentSummary.medications;
  let allergies = currentSummary.allergies;

  if (!patientName) {
    const nameMatch = text.match(/(?:my name is|i am|mera naam|naam)\s+([A-Za-z]+(?:\s+[A-Za-z]+)?)/i);
    if (nameMatch?.[1]) {
      patientName = nameMatch[1].replace(/\b(hai|is|age|and)\b/gi, "").trim();
    }
  }
  if (!patientAge) {
    const ageMatch =
      text.match(/(?:age\s*(?:is|:)?\s*|,\s*)(\d{1,3})\b/i) ??
      text.match(/\b(\d{1,3})\s*(?:years?\s*old|yrs?|y\/o|saal)\b/i);
    if (ageMatch?.[1]) {
      patientAge = `${ageMatch[1]}y`;
    }
  }

  if (/fever|bukhar|tap/i.test(lower)) symptoms.add("Fever");
  if (/headache|sar dard|sir dard|head/i.test(lower)) symptoms.add("Headache");
  if (/cough|khansi/i.test(lower)) symptoms.add("Cough");
  if (/throat|gala|kharaash/i.test(lower)) symptoms.add("Sore throat");
  if (/nausea|vomit|ulti|matli/i.test(lower)) symptoms.add("Nausea");
  if (/body ache|body pain|badan dard|myalgia/i.test(lower)) symptoms.add("Body ache");
  if (/chills|thandi|shiver/i.test(lower)) symptoms.add("Chills");
  if (/weak|fatigue|kamzori|tired/i.test(lower)) symptoms.add("Fatigue");

  // Check if user answered "no other symptoms" when asked
  const askedSymptoms = currentSummary.chief_complaint && currentSummary.duration && currentSummary.severity && symptoms.size === 0;
  if (askedSymptoms && /no\b|none|nothing|nahi|kuch nahi|naahi|only/i.test(lower)) {
    symptoms.add("None reported");
  }

  if (/pain|dard/i.test(lower) && !chiefComplaint) {
    chiefComplaint = isUrgent ? "Chest pain" : "Pain";
  }

  if (!chiefComplaint) {
    if (symptoms.size > 0) {
      chiefComplaint = Array.from(symptoms).join(" and ");
    } else {
      chiefComplaint = text.slice(0, 80);
    }
  } else if (symptoms.has("Fever") && symptoms.has("Headache") && !chiefComplaint.includes("Fever")) {
    chiefComplaint = "Fever with headache";
  }

  if (!duration) {
    if (/kal se|yesterday|one day|1 day|kal ratri/i.test(lower)) {
      duration = "Since yesterday (1 day)";
    } else if (/today|aaj|subah|morning|evening|shaam/i.test(lower)) {
      duration = text.slice(0, 60);
    } else if (/(\d+)\s*(day|din|days|hour|hr|hours|ghante|week|hafte)/i.test(lower)) {
      const m = lower.match(/(\d+\s*(?:day|din|days|hour|hr|hours|ghante|week|hafte)s?)/i);
      if (m) duration = m[1];
    } else if (currentSummary.chief_complaint && !currentSummary.duration && patientTurnCount >= 2) {
      duration = text.slice(0, 60);
    }
  }

  if (!severity) {
    const scaleMatch = lower.match(/(\d{1,2})\s*\/\s*10/);
    if (scaleMatch) {
      severity = `${scaleMatch[1]}/10`;
    } else if (/severe|bahut|tez|intense|unbearable|zyada/i.test(lower)) {
      severity = "Severe";
    } else if (/mild|halka|thoda|kam|slight/i.test(lower)) {
      severity = "Mild";
    } else if (/moderate|medium|theek|normal|101|102/i.test(lower)) {
      severity = "Moderate";
    } else if (currentSummary.duration && !currentSummary.severity && patientTurnCount >= 2) {
      severity = text.slice(0, 60);
    }
  }

  if (!medications) {
    const specificMed = text.match(/\b((?:paracetamol|dolo|crocin|cetirizine|amlodipine|ibuprofen|aspirin|azithromycin|amoxicillin)(?:\s+\d+\s*mg|\s+650|\s+500)?)/i);
    if (specificMed?.[1]) {
      medications = specificMed[1].trim();
    } else if (/no med|no medicine|none|nahi li|naahi/i.test(lower)) {
      medications = "None reported";
    } else if (/medicine|dava|dawai|tablet|goli/i.test(lower)) {
      medications = text.slice(0, 80);
    } else if (currentSummary.severity && symptoms.size > 0 && !currentSummary.medications && patientTurnCount >= 3) {
      medications = text.slice(0, 80);
    }
  }

  if (!allergies) {
    if (/no\s+(?:known\s+)?allerg|allerg(?:y|ies)?\s*(?::|is|are)?\s*(?:none|no|nahi|naahi)/i.test(lower)) {
      allergies = "No known allergies";
    } else if (/allerg(?:ic\s+to|y\s+to)?\s+([a-zA-Z0-9\s-]{2,40})/i.test(lower)) {
      const am = text.match(/allerg(?:ic\s+to|y\s+to)?\s+([a-zA-Z0-9\s-]{2,40})/i);
      allergies = am?.[1]?.trim() || text.slice(0, 80);
    } else if (/penicillin|sulfa/i.test(lower)) {
      allergies = text.match(/(penicillin|sulfa)/i)?.[1] ?? text.slice(0, 80);
    } else if (currentSummary.medications && !currentSummary.allergies && patientTurnCount >= 4) {
      allergies = /no|none|nahi|naahi/i.test(lower) ? "No known allergies" : text.slice(0, 80);
    }
  }

  const nextSummary: Summary = {
    patient_name: patientName,
    patient_age: patientAge,
    chief_complaint: chiefComplaint,
    duration,
    severity,
    associated_symptoms: Array.from(symptoms),
    medications,
    allergies,
    original_phrases: updatedPhrases,
    missing_fields: [],
    red_flags: redFlags,
    urgent: isUrgent,
  };
  nextSummary.missing_fields = computeMissingFields(nextSummary);

  const langMeta = getLanguageMeta(language);

  if (isUrgent) {
    return ConverseResponseSchema.parse({
      next_question: null,
      summary: nextSummary,
      intake_complete: true,
      assistant_message_language: langMeta.bcp47,
    });
  }

  const orderedFields = [
    "chief_complaint",
    "duration",
    "severity",
    "associated_symptoms",
    "medications",
    "allergies",
  ] as const;

  const nextMissingField = orderedFields.find((f) =>
    nextSummary.missing_fields.includes(f)
  );

  // Ask until all 6 core intake fields are captured (safety cap at 8 turns)
  const done = !nextMissingField || patientTurnCount >= 8;
  const qMap =
    language === "hi"
      ? FIELD_QUESTIONS.hi
      : language === "mr"
      ? FIELD_QUESTIONS.mr
      : FIELD_QUESTIONS.en;
  const nextQuestion = done ? null : qMap[nextMissingField];

  return ConverseResponseSchema.parse({
    next_question: nextQuestion,
    summary: nextSummary,
    intake_complete: done,
    assistant_message_language: langMeta.bcp47,
  });
}

export function buildDemoProposedEdit(options: {
  dictationText: string;
  currentSummary: Summary;
  currentDraftNote: string;
}): ProposedEdit {
  const { dictationText, currentSummary, currentDraftNote } = options;
  const lower = dictationText.toLowerCase();

  if (/headache duration|duration/i.test(lower)) {
    const newValue = dictationText.replace(/^add\s+/i, "").trim();
    const updatedDraft = currentDraftNote.includes("Duration:")
      ? currentDraftNote.replace(
          /Duration:.*$/m,
          `Duration: ${currentSummary.duration ?? "Not provided"} (${newValue})`
        )
      : `${currentDraftNote}\nHeadache Duration: ${newValue}`;

    return ProposedEditSchema.parse({
      field: "headache_duration",
      old_value: currentSummary.duration ?? null,
      new_value: newValue,
      note_draft: updatedDraft.startsWith("DRAFT")
        ? updatedDraft
        : `DRAFT — ${updatedDraft}`,
    });
  }

  if (/allerg/i.test(lower)) {
    return ProposedEditSchema.parse({
      field: "allergies",
      old_value: currentSummary.allergies ?? null,
      new_value: dictationText,
      note_draft: currentDraftNote.replace(
        /Allergies:.*$/m,
        `Allergies: ${dictationText}`
      ),
    });
  }

  return ProposedEditSchema.parse({
    field: "clinical_addendum",
    old_value: null,
    new_value: dictationText,
    note_draft: `${currentDraftNote}\nDoctor Addendum: ${dictationText}`,
  });
}
