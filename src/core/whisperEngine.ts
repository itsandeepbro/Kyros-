import type { VoiceSettings, WhisperModelStatus } from '../types/kyros';

export const WHISPER_BASE_MODEL_ID = 'onnx-community/whisper-base';

export const WHISPER_ALLOWED_MODELS = [
  'onnx-community/whisper-base',
  'Xenova/whisper-base',
] as const;

export const WHISPER_TARGET_SAMPLE_RATE = 16000;

export function normalizeWhisperModelId(modelId?: string): string {
  const trimmed = (modelId || '').trim();
  if ((WHISPER_ALLOWED_MODELS as readonly string[]).includes(trimmed)) {
    return trimmed;
  }
  return WHISPER_BASE_MODEL_ID;
}

export function mapVoiceLanguageToWhisper(language?: VoiceSettings['language']): string | undefined {
  switch (language) {
    case 'hi-IN':
      return 'hindi';
    case 'en-US':
      return 'english';
    case 'en-IN':
    default:
      // Auto-detect lets multilingual whisper-base transcribe Hinglish, English, and Hindi naturally
      return undefined;
  }
}

export function mergeFloat32Chunks(chunks: readonly Float32Array[]): Float32Array {
  let totalLength = 0;
  for (const chunk of chunks) {
    totalLength += chunk.length;
  }
  const merged = new Float32Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }
  return merged;
}

export function computeRmsLevel(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    sum += s * s;
  }
  return Math.sqrt(sum / samples.length);
}

export function resampleTo16kMono(
  input: Float32Array,
  sourceSampleRate: number,
  targetSampleRate: number = WHISPER_TARGET_SAMPLE_RATE,
): Float32Array {
  if (input.length === 0) return new Float32Array(0);
  if (!Number.isFinite(sourceSampleRate) || sourceSampleRate <= 0 || sourceSampleRate === targetSampleRate) {
    return new Float32Array(input);
  }
  const ratio = sourceSampleRate / targetSampleRate;
  const outputLength = Math.max(1, Math.round(input.length / ratio));
  const output = new Float32Array(outputLength);
  for (let i = 0; i < outputLength; i++) {
    const srcIdx = i * ratio;
    const idx0 = Math.floor(srcIdx);
    const idx1 = Math.min(input.length - 1, idx0 + 1);
    const frac = srcIdx - idx0;
    output[i] = input[idx0] * (1 - frac) + input[idx1] * frac;
  }
  return output;
}

export function encodeWav16kMono(
  samples: Float32Array,
  sampleRate: number = WHISPER_TARGET_SAMPLE_RATE,
): Uint8Array {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeAscii(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767), true);
    offset += 2;
  }

  return new Uint8Array(buffer);
}

export function arrayBufferToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  if (typeof btoa === 'function') {
    return btoa(binary);
  }
  return Buffer.from(bytes).toString('base64');
}

const WHISPER_HALLUCINATION_RE =
  /^(\[(?:blank[_\s-]?audio|silence|music|applause|laughter|inaudible|noise|sound)\]|\((?:music|silence|applause|laughter|sighs?|inaudible|background noise)\)|\.+|thank you(?: for watching)?[.!]?|thanks for watching[.!]?|you)$/i;

export function cleanWhisperTranscript(raw: string): string {
  let text = (raw || '')
    .replace(/\[(?:blank[_\s-]?audio|silence|music|applause|laughter|inaudible|noise)\]/gi, ' ')
    .replace(/\((?:music|silence|applause|laughter|inaudible|background noise)\)/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!text || WHISPER_HALLUCINATION_RE.test(text)) {
    return '';
  }
  return text;
}

export interface WhisperTranscribeOptions {
  language?: VoiceSettings['language'];
  modelId?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface WhisperTranscribeResult {
  text: string;
  modelId: string;
  backend: 'webgpu' | 'wasm' | 'server';
}

interface WorkerRequestPending {
  resolve: (value: { text?: string; backend?: 'webgpu' | 'wasm' }) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

export class WhisperBaseClient {
  private worker: Worker | null = null;
  private reqCounter = 0;
  private pending = new Map<number, WorkerRequestPending>();
  private statusListeners = new Set<(status: WhisperModelStatus) => void>();
  private fetchImpl: typeof fetch | undefined;
  private status: WhisperModelStatus = {
    state: 'idle',
    progress: 0,
    modelId: WHISPER_BASE_MODEL_ID,
    message: 'Whisper Base ready (loads on first voice capture or preload)',
    updatedAt: Date.now(),
  };

  constructor(options?: { fetchImpl?: typeof fetch }) {
    this.fetchImpl = options?.fetchImpl ?? (typeof fetch === 'function' ? fetch.bind(globalThis) : undefined);
  }

  getStatus(): WhisperModelStatus {
    return this.status;
  }

  subscribe(listener: (status: WhisperModelStatus) => void): () => void {
    this.statusListeners.add(listener);
    listener(this.status);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  private emitStatus(patch: Partial<WhisperModelStatus>) {
    this.status = {
      ...this.status,
      ...patch,
      updatedAt: Date.now(),
    };
    this.statusListeners.forEach((fn) => fn(this.status));
  }

  private ensureWorker(): Worker | null {
    if (this.worker) return this.worker;
    if (typeof Worker === 'undefined') return null;

    try {
      const worker = new Worker(new URL('../workers/whisperWorker.ts', import.meta.url), {
        type: 'module',
      });
      worker.onmessage = (ev: MessageEvent<Record<string, unknown>>) => {
        const msg = ev.data || {};
        if (msg.type === 'status') {
          this.emitStatus({
            state: (msg.state as WhisperModelStatus['state']) || 'loading',
            progress: typeof msg.progress === 'number' ? msg.progress : this.status.progress,
            modelId: typeof msg.modelId === 'string' ? msg.modelId : this.status.modelId,
            backend: (msg.backend as 'webgpu' | 'wasm' | undefined) ?? this.status.backend,
            message: typeof msg.message === 'string' ? msg.message : this.status.message,
          });
          return;
        }
        const id = typeof msg.id === 'number' ? msg.id : -1;
        const entry = this.pending.get(id);
        if (!entry) return;
        clearTimeout(entry.timer);
        this.pending.delete(id);

        if (msg.type === 'error') {
          entry.reject(new Error(typeof msg.error === 'string' ? msg.error : 'Whisper worker error'));
        } else {
          entry.resolve({
            text: typeof msg.text === 'string' ? msg.text : '',
            backend: (msg.backend as 'webgpu' | 'wasm' | undefined) || 'wasm',
          });
        }
      };
      worker.onerror = (err) => {
        const message = err?.message || 'Whisper worker failed to initialize.';
        for (const [id, entry] of this.pending.entries()) {
          clearTimeout(entry.timer);
          entry.reject(new Error(message));
          this.pending.delete(id);
        }
        this.worker = null;
      };
      this.worker = worker;
      return worker;
    } catch {
      return null;
    }
  }

  private postToWorker(
    payload: Record<string, unknown>,
    timeoutMs: number,
    transfer?: Transferable[],
  ): Promise<{ text?: string; backend?: 'webgpu' | 'wasm' }> {
    const worker = this.ensureWorker();
    if (!worker) {
      return Promise.reject(new Error('Web Worker unavailable in this environment.'));
    }
    const id = ++this.reqCounter;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error('Whisper Base worker request timed out.'));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      worker.postMessage({ ...payload, id }, transfer || []);
    });
  }

  async preload(modelIdInput?: string): Promise<WhisperModelStatus> {
    const modelId = normalizeWhisperModelId(modelIdInput);
    this.emitStatus({
      state: 'loading',
      progress: 5,
      modelId,
      message: `Loading ${modelId} (q8)...`,
    });

    try {
      const res = await this.postToWorker({ type: 'preload', modelId }, 120000);
      this.emitStatus({
        state: 'ready',
        progress: 100,
        modelId,
        backend: res.backend || 'wasm',
        message: `Whisper Base ready (${(res.backend || 'wasm').toUpperCase()})`,
      });
      return this.status;
    } catch (workerErr) {
      // Check server-side Whisper fallback readiness when Worker / Hub is blocked
      if (this.fetchImpl) {
        try {
          const resp = await this.fetchImpl('/api/stt/status');
          if (resp.ok) {
            const info = (await resp.json()) as { model?: string; ready?: boolean };
            this.emitStatus({
              state: 'ready',
              progress: 100,
              modelId: info.model || modelId,
              backend: 'server',
              message: 'Whisper Base ready via KYROS server STT fallback',
            });
            return this.status;
          }
        } catch {
          // ignore server probe error
        }
      }
      const errMsg = workerErr instanceof Error ? workerErr.message : 'Unable to load Whisper Base model.';
      this.emitStatus({
        state: 'error',
        progress: 0,
        modelId,
        message: errMsg,
      });
      return this.status;
    }
  }

  async transcribe(
    pcm16k: Float32Array,
    options?: WhisperTranscribeOptions,
  ): Promise<WhisperTranscribeResult> {
    if (pcm16k.length < 1600) {
      return { text: '', modelId: normalizeWhisperModelId(options?.modelId), backend: 'wasm' };
    }

    const modelId = normalizeWhisperModelId(options?.modelId);
    const whisperLanguage = mapVoiceLanguageToWhisper(options?.language);
    const timeoutMs = Math.max(8000, Math.min(120000, options?.timeoutMs ?? 60000));

    this.emitStatus({
      state: 'transcribing',
      modelId,
      message: 'Transcribing speech with Whisper Base...',
    });

    // 1. Try local Web Worker (@huggingface/transformers onnx-community/whisper-base)
    if (typeof Worker !== 'undefined') {
      try {
        const audioCopy = new Float32Array(pcm16k);
        const workerRes = await this.postToWorker(
          {
            type: 'transcribe',
            modelId,
            language: whisperLanguage,
            audio: audioCopy,
          },
          timeoutMs,
          [audioCopy.buffer],
        );
        const cleaned = cleanWhisperTranscript(workerRes.text || '');
        const backend = workerRes.backend || 'wasm';
        this.emitStatus({
          state: 'ready',
          progress: 100,
          modelId,
          backend,
          message: `Whisper Base ready (${backend.toUpperCase()})`,
        });
        return { text: cleaned, modelId, backend };
      } catch {
        // Fall through to server-side Whisper Base route if worker/CDN unavailable
      }
    }

    // 2. Server-side /api/stt/transcribe fallback
    if (!this.fetchImpl) {
      this.emitStatus({
        state: 'error',
        modelId,
        message: 'Whisper Worker and network fallback are unavailable.',
      });
      throw new Error('Whisper transcription unavailable in this runtime.');
    }

    const wavBytes = encodeWav16kMono(pcm16k, WHISPER_TARGET_SAMPLE_RATE);
    const wavBase64 = arrayBufferToBase64(wavBytes);
    const response = await this.fetchImpl('/api/stt/transcribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: options?.signal,
      body: JSON.stringify({
        wavBase64,
        language: whisperLanguage,
        modelId,
      }),
    });

    if (!response.ok) {
      let errText = `Server Whisper STT failed (${response.status}).`;
      try {
        const parsed = (await response.json()) as { error?: string };
        if (parsed.error) errText = parsed.error;
      } catch {
        // ignore JSON parse error
      }
      this.emitStatus({
        state: 'error',
        modelId,
        message: errText,
      });
      throw new Error(errText);
    }

    const data = (await response.json()) as { text?: string; model?: string };
    const cleaned = cleanWhisperTranscript(data.text || '');
    this.emitStatus({
      state: 'ready',
      progress: 100,
      modelId: data.model || modelId,
      backend: 'server',
      message: 'Whisper Base ready (Server STT)',
    });
    return {
      text: cleaned,
      modelId: data.model || modelId,
      backend: 'server',
    };
  }

  dispose() {
    for (const [, entry] of this.pending.entries()) {
      clearTimeout(entry.timer);
      entry.reject(new Error('Whisper client disposed.'));
    }
    this.pending.clear();
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }
}
