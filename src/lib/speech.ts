"use client";

import { getLanguageMeta, type Language } from "./schemas";

/**
 * Speaks `text` using browser speechSynthesis, preferring en-IN, hi-IN, or mr-IN voices.
 */
export function speakText(
  text: string,
  language: Language,
  callbacks?: {
    onStart?: () => void;
    onEnd?: () => void;
  }
): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    callbacks?.onEnd?.();
    return;
  }

  const synth = window.speechSynthesis;
  synth.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  const targetLang = getLanguageMeta(language).bcp47;
  utterance.lang = targetLang;
  utterance.rate = 0.96;

  const voices = synth.getVoices();
  const langPrefix = targetLang.split("-")[0].toLowerCase();
  const exactVoice = voices.find(
    (v) => v.lang.toLowerCase() === targetLang.toLowerCase()
  );
  const prefixVoice = voices.find((v) =>
    v.lang.toLowerCase().startsWith(langPrefix)
  );
  if (exactVoice) {
    utterance.voice = exactVoice;
  } else if (prefixVoice) {
    utterance.voice = prefixVoice;
  }

  let ended = false;
  const finish = () => {
    if (ended) return;
    ended = true;
    clearTimeout(safetyTimer);
    callbacks?.onEnd?.();
  };
  const safetyTimer = setTimeout(finish, 12000);

  utterance.onstart = () => callbacks?.onStart?.();
  utterance.onend = finish;
  utterance.onerror = finish;

  synth.speak(utterance);
}

export function stopSpeaking(): void {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = reader.result as string;
      const commaIdx = dataUrl.indexOf(",");
      resolve(commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl);
    };
    reader.onerror = () => reject(new Error("Failed to read audio blob"));
    reader.readAsDataURL(blob);
  });
}

export function getSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "audio/webm";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return "audio/webm";
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function hasWebSpeechRecognition(): boolean {
  if (typeof window === "undefined") return false;
  const win = window as unknown as {
    SpeechRecognition?: unknown;
    webkitSpeechRecognition?: unknown;
  };
  return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
}

/**
 * Starts browser Web Speech Recognition (en-IN / hi-IN / mr-IN) for instant
 * real-time voice detection. Returns a stop() handle or null if unsupported.
 */
export function startLiveSpeechRecognition(
  language: Language,
  callbacks: {
    onTranscriptUpdate: (fullText: string) => void;
    onEnd?: (finalText: string) => void;
    onError?: (errorCode: string) => void;
  }
): { stop: () => void } | null {
  if (typeof window === "undefined") return null;

  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  const Recognition = win.SpeechRecognition || win.webkitSpeechRecognition;
  if (!Recognition) return null;

  try {
    const recognition = new Recognition();
    recognition.lang =
      language === "auto"
        ? (typeof navigator !== "undefined" && navigator.language) || "en-IN"
        : getLanguageMeta(language).bcp47;
    recognition.interimResults = true;
    recognition.continuous = true;

    let latestCombined = "";
    let didFatalError = false;

    recognition.onresult = (event) => {
      const finalParts: string[] = [];
      const interimParts: string[] = [];
      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i];
        const chunk = (result[0]?.transcript ?? "").trim();
        if (!chunk) continue;
        if (result.isFinal) {
          finalParts.push(chunk);
        } else {
          interimParts.push(chunk);
        }
      }
      latestCombined = [...finalParts, ...interimParts].join(" ").trim();
      callbacks.onTranscriptUpdate(latestCombined);
    };

    recognition.onerror = (event) => {
      const code = event?.error || "speech-error";
      // If user paused or stopped with some words already captured, let onend submit them
      if ((code === "no-speech" || code === "aborted") && latestCombined.trim()) {
        return;
      }
      didFatalError = true;
      callbacks.onError?.(code);
    };

    recognition.onend = () => {
      if (!didFatalError) {
        callbacks.onEnd?.(latestCombined.trim());
      }
    };

    recognition.start();
    return {
      stop: () => {
        try {
          recognition.stop();
        } catch {
          // ignore if already stopped
        }
      },
    };
  } catch {
    return null;
  }
}
