/**
 * KYROS Speech & Wake-Word Engine
 *
 * - Sentence-by-sentence streaming TTS so Kyros speaks the first sentence
 *   immediately while the rest of the AI response is still streaming.
 * - Tolerant wake-word matching for "kyros" / "kairos" / "kairo" / "chaos" / "cyrus".
 */

export const KYROS_WAKE_WORD_VARIANTS = ['kyros', 'kairos', 'kairo', 'chaos', 'cyrus'] as const;

export interface WakeWordMatch {
  matched: boolean;
  wakeWord?: string;
  command: string;
}

const WAKE_WORD_REGEX =
  /^(?:(?:hey|ok|okay|hi|hello|yo)\s+)?(kyros|kairos|kairo|chaos|cyrus)\b[\s,.:;-]*(.*)$/i;

const WAKE_WORD_INLINE_REGEX = /\b(kyros|kairos|kairo|chaos|cyrus)\b[\s,.:;-]*(.*)$/i;

export function matchesKyrosWakeWord(transcript: string): WakeWordMatch {
  const clean = transcript.trim();
  if (!clean) return { matched: false, command: '' };

  const prefixMatch = clean.match(WAKE_WORD_REGEX);
  if (prefixMatch) {
    return {
      matched: true,
      wakeWord: prefixMatch[1].toLowerCase(),
      command: (prefixMatch[2] || '').trim(),
    };
  }

  const inlineMatch = clean.match(WAKE_WORD_INLINE_REGEX);
  if (inlineMatch) {
    return {
      matched: true,
      wakeWord: inlineMatch[1].toLowerCase(),
      command: (inlineMatch[2] || '').trim(),
    };
  }

  return { matched: false, command: clean };
}

export function sanitizeSpeechText(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' code block omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[#*_~>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Splits a streaming buffer into speakable complete sentences + remaining fragment.
 * Breaks on `.`, `!`, `?`, Devanagari danda `।`, or newline when a sentence has >= 12 chars.
 */
export function extractCompleteSentences(buffer: string): {
  sentences: string[];
  remainder: string;
} {
  const sentences: string[] = [];
  let cursor = 0;

  for (let i = 0; i < buffer.length; i++) {
    const ch = buffer[i];
    const isBoundary =
      ch === '!' ||
      ch === '?' ||
      ch === '।' ||
      ch === '\n' ||
      (ch === '.' && (i + 1 >= buffer.length || /\s/.test(buffer[i + 1])));

    if (isBoundary) {
      const candidate = buffer.slice(cursor, i + 1).trim();
      if (candidate.length >= 12 || (ch === '\n' && candidate.length >= 6)) {
        const cleaned = sanitizeSpeechText(candidate);
        if (cleaned) sentences.push(cleaned);
        cursor = i + 1;
      }
    }
  }

  return {
    sentences,
    remainder: buffer.slice(cursor),
  };
}

export interface StreamingTTSOptions {
  language: string;
  rate: number;
  startTimeoutMs?: number;
  onSpeakingChange?: (speaking: boolean) => void;
}

export class StreamingTTSEngine {
  private queue: string[] = [];
  private buffer = '';
  private speaking = false;
  private utterInFlight = false;
  private active = false;
  private language: string;
  private rate: number;
  private startTimeoutMs: number;
  private onSpeakingChange?: (speaking: boolean) => void;
  private startWatchdog: ReturnType<typeof setTimeout> | null = null;
  private durationWatchdog: ReturnType<typeof setTimeout> | null = null;
  private currentToken = 0;

  constructor(opts: StreamingTTSOptions) {
    this.language = opts.language || 'en-IN';
    this.rate = opts.rate || 1.05;
    this.startTimeoutMs = typeof opts.startTimeoutMs === 'number' ? opts.startTimeoutMs : 1200;
    this.onSpeakingChange = opts.onSpeakingChange;
  }

  updateConfig(opts: Partial<StreamingTTSOptions>) {
    if (opts.language) this.language = opts.language;
    if (typeof opts.rate === 'number') this.rate = opts.rate;
    if (typeof opts.startTimeoutMs === 'number') this.startTimeoutMs = opts.startTimeoutMs;
    if (opts.onSpeakingChange) this.onSpeakingChange = opts.onSpeakingChange;
  }

  isSpeaking(): boolean {
    return this.speaking;
  }

  private setSpeaking(next: boolean) {
    if (this.speaking !== next) {
      this.speaking = next;
      this.onSpeakingChange?.(next);
    }
  }

  private clearWatchdogs() {
    if (this.startWatchdog !== null) {
      clearTimeout(this.startWatchdog);
      this.startWatchdog = null;
    }
    if (this.durationWatchdog !== null) {
      clearTimeout(this.durationWatchdog);
      this.durationWatchdog = null;
    }
  }

  private canSpeak(): boolean {
    return (
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof SpeechSynthesisUtterance !== 'undefined'
    );
  }

  startStream() {
    this.stop();
    this.active = true;
  }

  pushDelta(chunk: string) {
    if (!this.active || !chunk) return;
    this.buffer += chunk;
    const { sentences, remainder } = extractCompleteSentences(this.buffer);
    this.buffer = remainder;
    if (sentences.length > 0) {
      for (const s of sentences) {
        this.queue.push(s);
      }
      this.drain();
    }
  }

  flush() {
    if (!this.active) return;
    const tail = sanitizeSpeechText(this.buffer);
    this.buffer = '';
    if (tail) {
      this.queue.push(tail);
      this.drain();
    } else if (this.queue.length === 0 && !this.utterInFlight) {
      this.active = false;
      this.setSpeaking(false);
    }
  }

  speakNow(rawText: string) {
    this.stop();
    const cleaned = sanitizeSpeechText(rawText);
    if (!cleaned || !this.canSpeak()) return;
    this.active = true;
    const { sentences, remainder } = extractCompleteSentences(cleaned);
    this.queue.push(...sentences);
    if (remainder.trim()) this.queue.push(remainder.trim());
    this.drain();
  }

  stop() {
    this.currentToken += 1;
    this.clearWatchdogs();
    this.active = false;
    this.utterInFlight = false;
    this.queue = [];
    this.buffer = '';
    if (this.canSpeak()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore browser synthesis cancel error
      }
    }
    this.setSpeaking(false);
  }

  private drain() {
    if (!this.canSpeak()) {
      this.queue = [];
      this.utterInFlight = false;
      this.active = false;
      this.setSpeaking(false);
      return;
    }
    if (this.utterInFlight) return;
    const next = this.queue.shift();
    if (!next) {
      this.active = false;
      this.setSpeaking(false);
      return;
    }

    const token = ++this.currentToken;
    this.clearWatchdogs();

    try {
      const clipped = next.slice(0, 420);
      const utter = new SpeechSynthesisUtterance(clipped);
      utter.lang = this.language;
      const safeRate = Math.max(0.7, Math.min(1.6, this.rate));
      utter.rate = safeRate;

      let started = false;
      this.utterInFlight = true;
      this.setSpeaking(true);

      const finishUtterance = (abortRemaining = false) => {
        if (token !== this.currentToken) return;
        this.clearWatchdogs();
        this.utterInFlight = false;
        if (abortRemaining) {
          this.queue = [];
          this.active = false;
          this.setSpeaking(false);
          return;
        }
        if (this.queue.length > 0) {
          this.drain();
        } else {
          this.active = false;
          this.setSpeaking(false);
        }
      };

      utter.onstart = () => {
        if (token !== this.currentToken) return;
        started = true;
        if (this.startWatchdog !== null) {
          clearTimeout(this.startWatchdog);
          this.startWatchdog = null;
        }
      };

      utter.onend = () => finishUtterance(false);
      utter.onerror = () => finishUtterance(false);

      // Watchdog 1: if browser/headless audio sink silently drops speech without firing onstart
      this.startWatchdog = setTimeout(() => {
        if (token !== this.currentToken || started) return;
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
        finishUtterance(true);
      }, this.startTimeoutMs);

      // Watchdog 2: safety cap in case onstart fires but onend never fires
      const maxDurationMs = Math.max(4000, Math.min(20000, Math.round((clipped.length * 110) / safeRate)));
      this.durationWatchdog = setTimeout(() => {
        if (token !== this.currentToken) return;
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
        finishUtterance(false);
      }, maxDurationMs);

      window.speechSynthesis.speak(utter);
    } catch {
      this.clearWatchdogs();
      this.utterInFlight = false;
      this.active = false;
      this.setSpeaking(false);
    }
  }
}
