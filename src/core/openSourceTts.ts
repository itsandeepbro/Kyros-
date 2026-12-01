import SamJs from 'sam-js';
import type { OpenSourceTtsPresetId } from '../types/kyros';

export interface OpenSourceTtsPreset {
  id: OpenSourceTtsPresetId;
  name: string;
  pitch: number;
  speed: number;
  throat: number;
  mouth: number;
}

export const OPEN_SOURCE_TTS_PRESETS: readonly OpenSourceTtsPreset[] = [
  {
    id: 'kyros-clear',
    name: 'KYROS Clear (Balanced Offline)',
    pitch: 64,
    speed: 72,
    throat: 128,
    mouth: 128,
  },
  {
    id: 'jarvis-deep',
    name: 'Calm Commander (Deep Baritone)',
    pitch: 76,
    speed: 74,
    throat: 145,
    mouth: 118,
  },
  {
    id: 'bright',
    name: 'Crisp Assistant (Lighter Tone)',
    pitch: 52,
    speed: 68,
    throat: 112,
    mouth: 138,
  },
  {
    id: 'warm',
    name: 'Warm Narrator (Smooth Formant)',
    pitch: 68,
    speed: 78,
    throat: 160,
    mouth: 145,
  },
] as const;

export const DEFAULT_OPENSOURCE_TTS_PRESET: OpenSourceTtsPresetId = 'kyros-clear';
export const SAM_SAMPLE_RATE = 22050;

export function resolveOpenSourceTtsPreset(id?: string): OpenSourceTtsPreset {
  return (
    OPEN_SOURCE_TTS_PRESETS.find((preset) => preset.id === id) ||
    OPEN_SOURCE_TTS_PRESETS[0]
  );
}

/**
 * Normalizes arbitrary assistant text into clean ASCII phrases suitable for SAM's reciter.
 */
export function sanitizeTextForSam(raw: string): string {
  return raw
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[—–]/g, ', ')
    .replace(/…/g, '...')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/[()[\]{}<>@#$%^*_~`|\\/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Splits normalized text into <= 140-character segments so SAM's internal phoneme buffer never overflows.
 */
export function splitSamChunks(text: string, maxLen = 140): string[] {
  const clean = sanitizeTextForSam(text);
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];

  const chunks: string[] = [];
  let remaining = clean;
  while (remaining.length > maxLen) {
    let splitAt = -1;
    for (let i = maxLen; i >= Math.floor(maxLen * 0.45); i--) {
      const ch = remaining[i];
      if (ch === '.' || ch === '!' || ch === '?' || ch === ',' || ch === ';') {
        splitAt = i + 1;
        break;
      }
    }
    if (splitAt === -1) {
      splitAt = remaining.lastIndexOf(' ', maxLen);
    }
    if (splitAt <= 0) {
      splitAt = maxLen;
    }
    const piece = remaining.slice(0, splitAt).trim();
    if (piece) chunks.push(piece);
    remaining = remaining.slice(splitAt).trim();
  }
  if (remaining) chunks.push(remaining);
  return chunks;
}

/**
 * Wraps 22050 Hz 8-bit unsigned mono PCM bytes in a standard 44-byte RIFF/WAVE header.
 */
export function encodePcm8Wav(pcm8: Uint8Array, sampleRate = SAM_SAMPLE_RATE): Uint8Array {
  const wav = new Uint8Array(44 + pcm8.length);
  const view = new DataView(wav.buffer);
  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      wav[offset + i] = str.charCodeAt(i);
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + pcm8.length, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM fmt chunk length
  view.setUint16(20, 1, true); // PCM format tag
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true); // Byte rate = sampleRate * 1 * 1
  view.setUint16(32, 1, true); // Block align
  view.setUint16(34, 8, true); // 8 bits per sample
  writeAscii(36, 'data');
  view.setUint32(40, pcm8.length, true);
  wav.set(pcm8, 44);
  return wav;
}

/**
 * Synthesizes spoken text offline using open-source SAM (sam-js) and returns a RIFF/WAVE byte array.
 */
export function synthesizeOpenSourceTtsWav(
  text: string,
  options?: { preset?: OpenSourceTtsPresetId; rate?: number },
): Uint8Array | null {
  const chunks = splitSamChunks(text);
  if (chunks.length === 0) return null;

  const preset = resolveOpenSourceTtsPreset(options?.preset);
  const rate =
    typeof options?.rate === 'number' && Number.isFinite(options.rate)
      ? Math.max(0.7, Math.min(1.5, options.rate))
      : 1.0;

  // In SAM, lower speed value = faster speaking rate
  const samSpeed = Math.max(32, Math.min(130, Math.round(preset.speed / rate)));

  const sam = new SamJs({
    pitch: preset.pitch,
    speed: samSpeed,
    throat: preset.throat,
    mouth: preset.mouth,
  });

  const pcmParts: Uint8Array[] = [];
  let totalBytes = 0;
  const gapBytes = Math.round(SAM_SAMPLE_RATE * 0.09);

  for (let i = 0; i < chunks.length; i++) {
    let rendered: Uint8Array | false = false;
    try {
      rendered = sam.buf8(chunks[i]);
    } catch {
      rendered = false;
    }
    if (rendered instanceof Uint8Array && rendered.length > 0) {
      pcmParts.push(rendered);
      totalBytes += rendered.length;
      if (i < chunks.length - 1) {
        const silence = new Uint8Array(gapBytes);
        silence.fill(128); // 8-bit unsigned midpoint silence
        pcmParts.push(silence);
        totalBytes += gapBytes;
      }
    }
  }

  if (totalBytes === 0) return null;

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const part of pcmParts) {
    combined.set(part, offset);
    offset += part.length;
  }

  return encodePcm8Wav(combined, SAM_SAMPLE_RATE);
}
