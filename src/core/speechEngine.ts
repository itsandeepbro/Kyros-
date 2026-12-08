import {
  DEFAULT_OPENSOURCE_TTS_PRESET,
  OPEN_SOURCE_TTS_PRESETS,
  synthesizeOpenSourceTtsWav,
} from './openSourceTts';
import type {
  GeminiTtsVoiceName,
  OpenSourceTtsPresetId,
  TtsPlaybackStatus,
  TtsProviderId,
  TtsStatusSnapshot,
} from '../types/kyros';

/**
 * KYROS Speech, Multi-Provider TTS & Wake-Word Engine
 *
 * - Primary cloud voice: ElevenLabs via server-side `/api/tts/speak`
 * - Secondary cloud voice: Gemini TTS via server-side `/api/tts/speak`
 * - Built-in offline open-source voice: SAM (`sam-js`) pure-JS 22kHz WAV synthesizer
 * - Graceful optional fallback: Device Web Speech (`window.speechSynthesis`)
 * - Strict sequential chunk queue + LRU blob cache + clean cancellation across turns
 */

export const KYROS_WAKE_WORD_VARIANTS = ['kyros', 'kairos', 'kairo', 'chaos', 'cyrus'] as const;

export const ELEVENLABS_VOICE_PRESETS = [
  { id: 'JBFqnCBsd6RMkjVDRZzb', name: 'George (Calm British · JARVIS-like)' },
  { id: '21m00Tcm4TlvDq8ikWAM', name: 'Rachel (Clear & Composed)' },
  { id: 'pNInz6obpgDQGcFmaJgB', name: 'Adam (Deep Narration)' },
  { id: 'EXAVITQu4vr4xnSDxMaL', name: 'Bella (Warm Conversational)' },
  { id: '9BWtsMINqrJLrRacOk9x', name: 'Aria (Expressive Multilingual)' },
  { id: 'ErXwobaYiN019PkySvjV', name: 'Antoni (Crisp & Focused)' },
] as const;

export const GEMINI_TTS_VOICE_LIST: GeminiTtsVoiceName[] = [
  'Kore',
  'Puck',
  'Charon',
  'Fenrir',
  'Zephyr',
];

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
    .replace(/https?:\/\/\S+/g, '')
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

function isCapacitorStandaloneRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as Window & { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (cap?.isNativePlatform?.()) return true;
  return window.location?.protocol === 'capacitor:' || window.location?.protocol === 'file:';
}

export async function fetchTtsStatus(geminiApiKey?: string): Promise<TtsStatusSnapshot> {
  if (isCapacitorStandaloneRuntime()) {
    return {
      elevenlabs: {
        configured: false,
        model: 'eleven_flash_v2_5',
        defaultVoiceId: 'JBFqnCBsd6RMkjVDRZzb',
      },
      gemini: {
        configured: Boolean(geminiApiKey?.trim()),
        defaultModel: 'gemini-3.8-flash-lite-tts',
        defaultVoice: 'Kore',
        voices: GEMINI_TTS_VOICE_LIST,
      },
      opensource: {
        configured: true,
        engine: 'sam-js',
        presets: OPEN_SOURCE_TTS_PRESETS.map((p) => p.id),
      },
      activeDefault: geminiApiKey?.trim() ? 'gemini' : 'opensource',
    };
  }
  const headers: Record<string, string> = {};
  if (geminiApiKey?.trim()) {
    headers['x-kyros-api-key'] = geminiApiKey.trim();
  }
  const res = await fetch('/api/tts/status', { headers });
  if (!res.ok) {
    throw new Error(`TTS status check failed (${res.status})`);
  }
  return (await res.json()) as TtsStatusSnapshot;
}

export async function fetchTtsVoices(): Promise<{
  elevenlabs: Array<{ id: string; name: string; accent?: string }>;
  gemini: GeminiTtsVoiceName[];
}> {
  if (isCapacitorStandaloneRuntime()) {
    return {
      elevenlabs: [...ELEVENLABS_VOICE_PRESETS],
      gemini: GEMINI_TTS_VOICE_LIST,
    };
  }
  try {
    const res = await fetch('/api/tts/voices');
    if (!res.ok) throw new Error('Voices endpoint failed');
    return (await res.json()) as {
      elevenlabs: Array<{ id: string; name: string; accent?: string }>;
      gemini: GeminiTtsVoiceName[];
    };
  } catch {
    return {
      elevenlabs: [...ELEVENLABS_VOICE_PRESETS],
      gemini: GEMINI_TTS_VOICE_LIST,
    };
  }
}

export interface StreamingTTSOptions {
  language: string;
  rate: number;
  provider?: TtsProviderId;
  elevenLabsVoiceId?: string;
  geminiTtsVoice?: GeminiTtsVoiceName;
  geminiTtsModel?: string;
  openSourceTtsPreset?: OpenSourceTtsPresetId;
  fallbackToDevice?: boolean;
  geminiApiKey?: string;
  availableCloudProviders?: { elevenlabs?: boolean; gemini?: boolean };
  startTimeoutMs?: number;
  fetchImpl?: typeof fetch;
  onSpeakingChange?: (speaking: boolean) => void;
  onStatusChange?: (status: TtsPlaybackStatus) => void;
}

export class StreamingTTSEngine {
  private queue: string[] = [];
  private buffer = '';
  private speaking = false;
  private utterInFlight = false;
  private active = false;
  private language: string;
  private rate: number;
  private provider: TtsProviderId;
  private elevenLabsVoiceId: string;
  private geminiTtsVoice: GeminiTtsVoiceName;
  private geminiTtsModel: string;
  private openSourceTtsPreset: OpenSourceTtsPresetId;
  private fallbackToDevice: boolean;
  private geminiApiKey: string;
  private startTimeoutMs: number;
  private fetchImpl?: typeof fetch;
  private onSpeakingChange?: (speaking: boolean) => void;
  private onStatusChange?: (status: TtsPlaybackStatus) => void;

  private startWatchdog: ReturnType<typeof setTimeout> | null = null;
  private durationWatchdog: ReturnType<typeof setTimeout> | null = null;
  private currentToken = 0;

  private activeAbortController: AbortController | null = null;
  private activeAudio: HTMLAudioElement | null = null;
  private activeObjectUrl: string | null = null;
  private audioCache = new Map<string, Blob>();
  private lastStatus: TtsPlaybackStatus | null = null;
  private availableCloudProviders?: { elevenlabs?: boolean; gemini?: boolean };
  private unavailableCloudProviders = new Set<'elevenlabs' | 'gemini'>();

  constructor(opts: StreamingTTSOptions) {
    this.language = opts.language || 'en-IN';
    this.rate = opts.rate || 1.0;
    this.provider = opts.provider || 'elevenlabs';
    this.elevenLabsVoiceId = opts.elevenLabsVoiceId || 'JBFqnCBsd6RMkjVDRZzb';
    this.geminiTtsVoice = opts.geminiTtsVoice || 'Kore';
    this.geminiTtsModel = opts.geminiTtsModel || 'gemini-3.8-flash-lite-tts';
    this.openSourceTtsPreset = opts.openSourceTtsPreset || DEFAULT_OPENSOURCE_TTS_PRESET;
    this.fallbackToDevice = opts.fallbackToDevice !== false;
    this.geminiApiKey = opts.geminiApiKey || '';
    this.availableCloudProviders = opts.availableCloudProviders;
    this.startTimeoutMs = typeof opts.startTimeoutMs === 'number' ? opts.startTimeoutMs : 2200;
    this.fetchImpl = opts.fetchImpl;
    this.onSpeakingChange = opts.onSpeakingChange;
    this.onStatusChange = opts.onStatusChange;
  }

  updateConfig(opts: Partial<StreamingTTSOptions>) {
    if (opts.language) this.language = opts.language;
    if (typeof opts.rate === 'number') this.rate = opts.rate;
    if (opts.provider && opts.provider !== this.provider) {
      this.provider = opts.provider;
      this.unavailableCloudProviders.clear();
    }
    if (opts.elevenLabsVoiceId !== undefined) {
      this.elevenLabsVoiceId = opts.elevenLabsVoiceId || 'JBFqnCBsd6RMkjVDRZzb';
    }
    if (opts.geminiTtsVoice) this.geminiTtsVoice = opts.geminiTtsVoice;
    if (opts.geminiTtsModel) this.geminiTtsModel = opts.geminiTtsModel;
    if (opts.openSourceTtsPreset) this.openSourceTtsPreset = opts.openSourceTtsPreset;
    if (typeof opts.fallbackToDevice === 'boolean') this.fallbackToDevice = opts.fallbackToDevice;
    if (opts.geminiApiKey !== undefined && opts.geminiApiKey !== this.geminiApiKey) {
      this.geminiApiKey = opts.geminiApiKey;
      this.unavailableCloudProviders.delete('gemini');
    }
    if (opts.availableCloudProviders !== undefined) {
      this.availableCloudProviders = opts.availableCloudProviders;
    }
    if (typeof opts.startTimeoutMs === 'number') this.startTimeoutMs = opts.startTimeoutMs;
    if (opts.fetchImpl) this.fetchImpl = opts.fetchImpl;
    if (opts.onSpeakingChange) this.onSpeakingChange = opts.onSpeakingChange;
    if (opts.onStatusChange) this.onStatusChange = opts.onStatusChange;
  }

  resetCloudAvailability() {
    this.unavailableCloudProviders.clear();
  }

  isSpeaking(): boolean {
    return this.speaking;
  }

  getLastStatus(): TtsPlaybackStatus | null {
    return this.lastStatus;
  }

  private emitStatus(
    provider: TtsProviderId,
    state: TtsPlaybackStatus['state'],
    message: string,
  ) {
    const status: TtsPlaybackStatus = {
      provider,
      state,
      message,
      updatedAt: Date.now(),
    };
    this.lastStatus = status;
    this.onStatusChange?.(status);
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

  private cleanupAudioResources() {
    if (this.activeAudio) {
      try {
        this.activeAudio.onended = null;
        this.activeAudio.onerror = null;
        this.activeAudio.pause();
        this.activeAudio.src = '';
      } catch {
        // ignore audio teardown errors
      }
      this.activeAudio = null;
    }
    if (this.activeObjectUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      try {
        URL.revokeObjectURL(this.activeObjectUrl);
      } catch {
        // ignore revoke error
      }
      this.activeObjectUrl = null;
    }
  }

  private canUseDeviceSpeech(): boolean {
    return (
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof SpeechSynthesisUtterance !== 'undefined'
    );
  }

  private canPlayAudioElement(): boolean {
    return typeof Audio !== 'undefined';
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
      void this.drain();
    }
  }

  flush() {
    if (!this.active) return;
    const tail = sanitizeSpeechText(this.buffer);
    this.buffer = '';
    if (tail) {
      this.queue.push(tail);
      void this.drain();
    } else if (this.queue.length === 0 && !this.utterInFlight) {
      this.active = false;
      this.setSpeaking(false);
    }
  }

  speakNow(rawText: string) {
    this.stop();
    const cleaned = sanitizeSpeechText(rawText);
    if (!cleaned) return;
    this.active = true;
    const { sentences, remainder } = extractCompleteSentences(cleaned);
    this.queue.push(...sentences);
    if (remainder.trim()) this.queue.push(remainder.trim());
    void this.drain();
  }

  stop() {
    this.currentToken += 1;
    this.clearWatchdogs();
    if (this.activeAbortController) {
      try {
        this.activeAbortController.abort();
      } catch {
        // ignore abort error
      }
      this.activeAbortController = null;
    }
    this.cleanupAudioResources();
    this.active = false;
    this.utterInFlight = false;
    this.queue = [];
    this.buffer = '';
    if (this.canUseDeviceSpeech()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore browser synthesis cancel error
      }
    }
    this.setSpeaking(false);
  }

  private cachePut(key: string, blob: Blob) {
    if (this.audioCache.size >= 15) {
      const oldestKey = this.audioCache.keys().next().value;
      if (oldestKey) this.audioCache.delete(oldestKey);
    }
    this.audioCache.set(key, blob);
  }

  private async fetchCloudSpeechBlob(
    provider: 'elevenlabs' | 'gemini',
    text: string,
    signal: AbortSignal,
  ): Promise<Blob> {
    const fetcher = this.fetchImpl || (typeof fetch !== 'undefined' ? fetch.bind(globalThis) : null);
    if (!fetcher) {
      throw new Error('Fetch API unavailable for cloud TTS.');
    }

    const cacheKey = `${provider}:${provider === 'elevenlabs' ? this.elevenLabsVoiceId : this.geminiTtsVoice}:${this.rate.toFixed(1)}:${text}`;
    const cached = this.audioCache.get(cacheKey);
    if (cached) return cached;

    if (isCapacitorStandaloneRuntime()) {
      throw new Error('Cloud server TTS route is unavailable inside offline APK runtime.');
    }

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (this.geminiApiKey.trim()) {
      headers['x-kyros-api-key'] = this.geminiApiKey.trim();
    }

    const res = await fetcher('/api/tts/speak', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        text,
        provider,
        voiceId: this.elevenLabsVoiceId,
        geminiVoice: this.geminiTtsVoice,
        geminiModel: this.geminiTtsModel,
        language: this.language,
        speed: this.rate,
      }),
      signal,
    });

    if (!res.ok) {
      const errJson = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
      if (
        res.status === 503 ||
        res.status === 401 ||
        res.status === 403 ||
        errJson.code === 'ELEVENLABS_UNCONFIGURED' ||
        errJson.code === 'GEMINI_TTS_UNCONFIGURED' ||
        errJson.code === 'GEMINI_TTS_UNAVAILABLE'
      ) {
        this.unavailableCloudProviders.add(provider);
      }
      throw new Error(errJson.error || `Cloud TTS failed (${res.status}).`);
    }

    const blob = await res.blob();
    if (!blob || blob.size === 0) {
      throw new Error('Cloud TTS returned empty audio.');
    }
    this.cachePut(cacheKey, blob);
    return blob;
  }

  private playAudioBlob(blob: Blob, token: number): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      if (token !== this.currentToken) {
        resolve();
        return;
      }
      if (!this.canPlayAudioElement() || typeof URL?.createObjectURL !== 'function') {
        reject(new Error('HTML5 Audio playback unavailable in this environment.'));
        return;
      }

      this.cleanupAudioResources();
      const url = URL.createObjectURL(blob);
      this.activeObjectUrl = url;
      const audio = new Audio(url);
      this.activeAudio = audio;
      audio.playbackRate = 1.0;

      const safetyTimer = setTimeout(() => {
        if (token === this.currentToken) {
          this.cleanupAudioResources();
          resolve();
        }
      }, 30000);

      audio.onended = () => {
        clearTimeout(safetyTimer);
        if (token === this.currentToken) {
          this.cleanupAudioResources();
        }
        resolve();
      };

      audio.onerror = () => {
        clearTimeout(safetyTimer);
        if (token === this.currentToken) {
          this.cleanupAudioResources();
        }
        reject(new Error('Audio element playback failed.'));
      };

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch((err) => {
          clearTimeout(safetyTimer);
          if (token === this.currentToken) {
            this.cleanupAudioResources();
          }
          reject(err instanceof Error ? err : new Error('Browser blocked audio autoplay.'));
        });
      }
    });
  }

  private playDeviceSpeech(text: string, token: number): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      if (token !== this.currentToken) {
        resolve();
        return;
      }
      if (!this.canUseDeviceSpeech()) {
        reject(new Error('Device SpeechSynthesis unavailable.'));
        return;
      }

      this.clearWatchdogs();
      try {
        // Ensure prior stalled Chrome speech queues are cleared cleanly before starting
        window.speechSynthesis.cancel();
      } catch {
        // ignore cancel error
      }

      const clipped = text.slice(0, 420);
      const utter = new SpeechSynthesisUtterance(clipped);
      utter.lang = this.language;
      const safeRate = Math.max(0.7, Math.min(1.5, this.rate));
      utter.rate = safeRate;

      let started = false;
      let settled = false;
      const finish = (err?: Error) => {
        if (settled) return;
        settled = true;
        this.clearWatchdogs();
        if (err) reject(err);
        else resolve();
      };

      utter.onstart = () => {
        if (token !== this.currentToken) return;
        started = true;
        if (this.startWatchdog !== null) {
          clearTimeout(this.startWatchdog);
          this.startWatchdog = null;
        }
      };
      utter.onend = () => finish();
      utter.onerror = () => finish(new Error('Device speech synthesis error.'));

      this.startWatchdog = setTimeout(() => {
        if (token !== this.currentToken || started) return;
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
        finish(new Error('Device speech engine did not start in time.'));
      }, this.startTimeoutMs);

      const maxDurationMs = Math.max(4500, Math.min(22000, Math.round((clipped.length * 115) / safeRate)));
      this.durationWatchdog = setTimeout(() => {
        if (token !== this.currentToken) return;
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
        finish();
      }, maxDurationMs);

      try {
        window.speechSynthesis.speak(utter);
      } catch (err) {
        finish(err instanceof Error ? err : new Error('Failed to start device speech.'));
      }
    });
  }

  private getOpenSourceSpeechBlob(text: string): Blob {
    const cacheKey = `opensource:${this.openSourceTtsPreset}:${this.rate.toFixed(1)}:${text}`;
    const cached = this.audioCache.get(cacheKey);
    if (cached) return cached;

    const wavBytes = synthesizeOpenSourceTtsWav(text, {
      preset: this.openSourceTtsPreset,
      rate: this.rate,
    });
    if (!wavBytes) {
      throw new Error('Open-Source TTS could not synthesize non-ASCII or empty text.');
    }
    const copy = new Uint8Array(wavBytes.length);
    copy.set(wavBytes);
    const blob = new Blob([copy.buffer], { type: 'audio/wav' });
    this.cachePut(cacheKey, blob);
    return blob;
  }

  private async playOpenSourceSpeech(text: string, token: number): Promise<void> {
    if (token !== this.currentToken) return;
    const blob = this.getOpenSourceSpeechBlob(text);
    await this.playAudioBlob(blob, token);
  }

  private async speakChunkWithFallback(chunk: string, token: number): Promise<void> {
    const chosen = this.provider;
    const cloudChain: Array<'elevenlabs' | 'gemini'> =
      chosen === 'elevenlabs'
        ? ['elevenlabs', 'gemini']
        : chosen === 'gemini'
          ? ['gemini', 'elevenlabs']
          : [];

    let lastErrorMessage = '';

    for (const cloudProvider of cloudChain) {
      if (token !== this.currentToken) return;
      if (this.availableCloudProviders?.[cloudProvider] === false) {
        lastErrorMessage =
          cloudProvider === 'elevenlabs'
            ? 'ElevenLabs server key not configured.'
            : 'Gemini TTS unavailable.';
        continue;
      }
      if (this.unavailableCloudProviders.has(cloudProvider)) {
        lastErrorMessage = `${cloudProvider === 'elevenlabs' ? 'ElevenLabs' : 'Gemini TTS'} unavailable in this environment.`;
        continue;
      }
      const abortCtrl = new AbortController();
      this.activeAbortController = abortCtrl;
      try {
        this.emitStatus(
          cloudProvider,
          'fetching',
          `Synthesizing voice via ${cloudProvider === 'elevenlabs' ? 'ElevenLabs' : 'Gemini TTS'}...`,
        );
        const blob = await this.fetchCloudSpeechBlob(cloudProvider, chunk, abortCtrl.signal);
        if (token !== this.currentToken) return;
        this.activeAbortController = null;
        this.emitStatus(
          cloudProvider,
          'playing',
          `Playing ${cloudProvider === 'elevenlabs' ? 'ElevenLabs' : 'Gemini TTS'} audio`,
        );
        await this.playAudioBlob(blob, token);
        return;
      } catch (err) {
        this.activeAbortController = null;
        if (token !== this.currentToken || (err instanceof Error && err.name === 'AbortError')) {
          return;
        }
        lastErrorMessage = err instanceof Error ? err.message : 'Cloud TTS unavailable.';
      }
    }

    if (chosen === 'opensource') {
      if (token !== this.currentToken) return;
      try {
        this.emitStatus('opensource', 'playing', 'Playing Open-Source Offline TTS (SAM WAV)');
        await this.playOpenSourceSpeech(chunk, token);
        return;
      } catch (err) {
        if (token !== this.currentToken) return;
        lastErrorMessage = err instanceof Error ? err.message : 'Open-Source TTS playback failed.';
        if (!this.fallbackToDevice) {
          this.emitStatus('opensource', 'error', lastErrorMessage);
          throw new Error(lastErrorMessage);
        }
      }
    }

    if (chosen === 'device' || this.fallbackToDevice) {
      if (token !== this.currentToken) return;
      if (this.canUseDeviceSpeech()) {
        try {
          if (chosen !== 'device' && lastErrorMessage) {
            this.emitStatus(
              'device',
              'fallback',
              `${lastErrorMessage} Using device voice fallback.`,
            );
          } else {
            this.emitStatus('device', 'playing', 'Playing via device voice');
          }
          await this.playDeviceSpeech(chunk, token);
          return;
        } catch (deviceErr) {
          if (token !== this.currentToken) return;
          lastErrorMessage =
            deviceErr instanceof Error ? deviceErr.message : 'Device speech unavailable.';
        }
      }

      // Final offline open-source WAV fallback if device speech is missing or stalled
      if (chosen !== 'opensource') {
        try {
          this.emitStatus(
            'opensource',
            'fallback',
            lastErrorMessage
              ? `${lastErrorMessage} Using Open-Source Offline TTS.`
              : 'Using Open-Source Offline TTS (SAM WAV).',
          );
          await this.playOpenSourceSpeech(chunk, token);
          return;
        } catch (ossErr) {
          if (token !== this.currentToken) return;
          lastErrorMessage =
            ossErr instanceof Error ? ossErr.message : lastErrorMessage || 'Speech output unavailable.';
        }
      }
    }

    if (lastErrorMessage) {
      this.emitStatus(chosen, 'error', lastErrorMessage);
    }
    throw new Error(lastErrorMessage || 'Speech output unavailable.');
  }

  private async drain() {
    if (this.utterInFlight) return;
    const next = this.queue.shift();
    if (!next) {
      this.active = false;
      this.setSpeaking(false);
      return;
    }

    const token = ++this.currentToken;
    this.utterInFlight = true;
    this.setSpeaking(true);

    try {
      await this.speakChunkWithFallback(next, token);
    } catch (err) {
      if (token === this.currentToken) {
        const msg = err instanceof Error ? err.message : 'Voice playback unavailable.';
        this.emitStatus(this.provider, 'error', msg);
      }
    } finally {
      if (token === this.currentToken) {
        this.utterInFlight = false;
        if (this.queue.length > 0) {
          void this.drain();
        } else {
          this.active = false;
          this.setSpeaking(false);
        }
      }
    }
  }
}
