import 'dotenv/config';
import express from 'express';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { registerMultiAgentRoutes } from './server/multiAgentRoutes';

const GEMINI_FAST_CHAIN = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3.8-flash',
  'gemini-4-hydrogen',
] as const;

function buildGeminiFallbackChain(requested?: string): string[] {
  const clean = (requested || '').trim();
  const list: string[] = [];
  if (clean && /^[a-zA-Z0-9._-]+$/.test(clean) && !/gemini-(1\.5|2\.0|pro$)/i.test(clean)) {
    list.push(clean);
  }
  for (const m of GEMINI_FAST_CHAIN) {
    if (!list.includes(m)) list.push(m);
  }
  return list;
}

function shouldFallbackGeminiError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return /\b(429|503|500|504|404|NOT_FOUND|RESOURCE_EXHAUSTED|UNAVAILABLE|OVERLOADED|DEADLINE_EXCEEDED|timeout|timed\s*out|aborted)\b/i.test(msg);
}

async function withTimeoutRace<T>(promise: Promise<T>, ms: number, signal?: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      const err = new Error(`Model request timed out after ${Math.round(ms / 1000)}s.`);
      err.name = 'AbortError';
      reject(err);
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      const err = new Error('Request cancelled.');
      err.name = 'AbortError';
      reject(err);
    };
    if (signal?.aborted) {
      onAbort();
      return;
    }
    signal?.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (v) => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        reject(e);
      },
    );
  });
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT || 3000);

const defaultJsonParser = express.json({ limit: '2mb' });
app.use((req, res, next) => {
  if (req.path === '/api/stt/transcribe') return next();
  return defaultJsonParser(req, res, next);
});

// --- Security: Safe Outbound URL Validation ---
// Allows local Ollama/Hermes endpoints (localhost/127.0.0.1) and HTTPS external APIs,
// while strictly blocking cloud metadata services, link-local ranges, and non-HTTP(S) schemes.
function validateEndpointUrl(rawUrl: string, allowLoopback: boolean): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid endpoint URL format.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http and https protocols are permitted.');
  }

  const host = parsed.hostname.toLowerCase();
  const blockedHosts = new Set([
    '169.254.169.254',
    'metadata.google.internal',
    'metadata.goog',
    '0.0.0.0',
    '[::]',
  ]);

  if (blockedHosts.has(host) || host.startsWith('169.254.') || host.startsWith('fe80:') || host.startsWith('[fe80:')) {
    throw new Error('Access to link-local or cloud metadata addresses is blocked.');
  }

  const isLoopback = host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
  if (isLoopback && !allowLoopback) {
    throw new Error('Loopback addresses are only allowed for local Ollama or Hermes bridges.');
  }

  if (!isLoopback && parsed.protocol !== 'https:') {
    // Allow explicit local LAN IPs only for Ollama/Hermes if http, otherwise require https for remote hosts
    const isPrivateLan =
      host.startsWith('192.168.') ||
      host.startsWith('10.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host);
    if (!allowLoopback || !isPrivateLan) {
      throw new Error('Remote API endpoints must use HTTPS.');
    }
  }

  return parsed;
}

// --- Gemini Client Helper ---
function getGeminiClient(overrideKey?: string): GoogleGenAI | null {
  const apiKey = (overrideKey || process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function readUserApiKeyHeader(req: express.Request): string {
  const raw = req.headers['x-kyros-api-key'];
  if (typeof raw === 'string') return raw.trim();
  if (Array.isArray(raw) && typeof raw[0] === 'string') return raw[0].trim();
  return '';
}

// --- Real OS CPU Delta Sampling ---
let prevCpuSnapshot = os.cpus();

function sampleCpuUsagePercent(): number {
  const current = os.cpus();
  let idleDiff = 0;
  let totalDiff = 0;

  for (let i = 0; i < current.length; i++) {
    const prevTimes = prevCpuSnapshot[i]?.times;
    const curTimes = current[i].times;
    if (!prevTimes) continue;
    const prevTotal = prevTimes.user + prevTimes.nice + prevTimes.sys + prevTimes.idle + prevTimes.irq;
    const curTotal = curTimes.user + curTimes.nice + curTimes.sys + curTimes.idle + curTimes.irq;
    idleDiff += Math.max(0, curTimes.idle - prevTimes.idle);
    totalDiff += Math.max(0, curTotal - prevTotal);
  }
  prevCpuSnapshot = current;

  if (totalDiff === 0) {
    const load1 = os.loadavg()[0] || 0;
    const cores = Math.max(1, current.length);
    return Math.min(100, Math.round((load1 / cores) * 100));
  }
  return Math.max(0, Math.min(100, Math.round(((totalDiff - idleDiff) / totalDiff) * 100)));
}

// --- API: Real System Metrics ---
app.get('/api/system/metrics', (_req, res) => {
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = Math.max(0, totalMem - freeMem);
  const ramPercent = totalMem > 0 ? Math.round((usedMem / totalMem) * 100) : 0;
  const cpuPercent = sampleCpuUsagePercent();
  const cpus = os.cpus();
  const memUsage = process.memoryUsage();

  res.json({
    source: 'kyros-host-os',
    timestamp: Date.now(),
    cpu: {
      usagePercent: cpuPercent,
      cores: cpus.length,
      model: cpus[0]?.model || 'Host CPU',
      loadAvg: os.loadavg().map((n) => Number(n.toFixed(2))),
    },
    ram: {
      usagePercent: ramPercent,
      usedBytes: usedMem,
      totalBytes: totalMem,
      freeBytes: freeMem,
    },
    process: {
      uptimeSeconds: Math.floor(process.uptime()),
      rssBytes: memUsage.rss,
      heapUsedBytes: memUsage.heapUsed,
      nodeVersion: process.version,
      platform: os.platform(),
      arch: os.arch(),
    },
  });
});

// --- API: Provider & Integration Environment Status (Never exposes keys) ---
app.get('/api/providers/status', (_req, res) => {
  const hasGemini = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');
  const hasOpenAI = Boolean(process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY.trim().length > 0);
  const openAIBaseUrl = process.env.OPENAI_BASE_URL?.trim() || 'https://api.openai.com/v1';
  const ollamaBaseUrl = process.env.OLLAMA_BASE_URL?.trim() || 'http://127.0.0.1:11434';
  const hermesBaseUrl = process.env.HERMES_BASE_URL?.trim() || '';

  res.json({
    gemini: {
      configured: hasGemini,
      defaultModel: 'gemini-3.5-flash-lite',
      supportedModels: ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-4-hydrogen'],
      authSource: hasGemini ? 'Server environment (GEMINI_API_KEY)' : 'Not configured in server Secrets',
    },
    ollama: {
      configured: true,
      defaultBaseUrl: ollamaBaseUrl,
      defaultModel: process.env.OLLAMA_MODEL?.trim() || 'llama3.2',
      apiModes: ['native', 'openai-compatible'],
    },
    openai: {
      configured: hasOpenAI,
      defaultBaseUrl: openAIBaseUrl,
      defaultModel: process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini',
      authSource: hasOpenAI ? 'Server environment (OPENAI_API_KEY)' : 'Set OPENAI_API_KEY in server Secrets',
    },
    hermes: {
      configured: Boolean(hermesBaseUrl),
      defaultBaseUrl: hermesBaseUrl,
    },
  });
});

// --- API: KYROS TTS Status, Voices & Synthesis (ElevenLabs Primary + Gemini Secondary) ---
const ELEVENLABS_VOICE_PRESETS = [
  { id: 'JBFqnCBsd6RMkjVDRZzb', name: 'George (Calm British · JARVIS-like)', accent: 'British' },
  { id: '21m00Tcm4TlvDq8ikWAM', name: 'Rachel (Clear & Composed)', accent: 'American' },
  { id: 'pNInz6obpgDQGcFmaJgB', name: 'Adam (Deep Narration)', accent: 'American' },
  { id: 'EXAVITQu4vr4xnSDxMaL', name: 'Bella (Warm Conversational)', accent: 'American' },
  { id: '9BWtsMINqrJLrRacOk9x', name: 'Aria (Expressive Multilingual)', accent: 'Multilingual' },
  { id: 'ErXwobaYiN019PkySvjV', name: 'Antoni (Crisp & Focused)', accent: 'American' },
];

const GEMINI_TTS_VOICES = ['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr'] as const;

function sanitizeElevenLabsVoiceId(raw?: string): string {
  const clean = (raw || process.env.ELEVENLABS_VOICE_ID || 'JBFqnCBsd6RMkjVDRZzb').trim();
  if (/^[a-zA-Z0-9_-]{8,64}$/.test(clean)) return clean;
  return 'JBFqnCBsd6RMkjVDRZzb';
}

function resolveGeminiTtsModel(raw?: string): string {
  const clean = (raw || process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-lite-tts').trim();
  if (clean === 'gemini-2.5-flash-tts') return 'gemini-3.8-flash-lite-tts';
  if (clean === 'gemini-3.8-flash-tts' || clean === 'gemini-3.8-flash-lite-tts') return clean;
  return 'gemini-3.8-flash-lite-tts';
}

function resolveGeminiTtsVoice(raw?: string): (typeof GEMINI_TTS_VOICES)[number] {
  const clean = (raw || process.env.GEMINI_TTS_VOICE || 'Kore').trim();
  return (GEMINI_TTS_VOICES as readonly string[]).includes(clean)
    ? (clean as (typeof GEMINI_TTS_VOICES)[number])
    : 'Kore';
}

app.get('/api/tts/status', (req, res) => {
  const hasElevenLabs = Boolean(process.env.ELEVENLABS_API_KEY?.trim());
  const userGeminiKey = readUserApiKeyHeader(req);
  const hasGemini = Boolean(getGeminiClient(userGeminiKey));
  const defaultVoiceId = sanitizeElevenLabsVoiceId();

  res.json({
    elevenlabs: {
      configured: hasElevenLabs,
      model: process.env.ELEVENLABS_MODEL_ID?.trim() || 'eleven_flash_v2_5',
      defaultVoiceId,
    },
    gemini: {
      configured: hasGemini,
      defaultModel: resolveGeminiTtsModel(),
      defaultVoice: resolveGeminiTtsVoice(),
      voices: [...GEMINI_TTS_VOICES],
    },
    activeDefault: hasElevenLabs ? 'elevenlabs' : hasGemini ? 'gemini' : 'device',
  });
});

app.get('/api/tts/voices', async (_req, res) => {
  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  let elevenLabsVoices = ELEVENLABS_VOICE_PRESETS;

  if (apiKey) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const resp = await fetch('https://api.elevenlabs.io/v1/voices', {
        headers: { 'xi-api-key': apiKey, Accept: 'application/json' },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (resp.ok) {
        const json = (await resp.json().catch(() => ({}))) as {
          voices?: Array<{ voice_id?: string; name?: string; labels?: Record<string, string> }>;
        };
        if (Array.isArray(json.voices) && json.voices.length > 0) {
          elevenLabsVoices = json.voices
            .filter((v) => v.voice_id && v.name)
            .slice(0, 24)
            .map((v) => ({
              id: String(v.voice_id),
              name: String(v.name),
              accent: String(v.labels?.accent || v.labels?.language || 'Voice'),
            }));
        }
      }
    } catch {
      // Keep curated preset list if ElevenLabs voices directory times out
    }
  }

  res.json({
    elevenlabs: elevenLabsVoices,
    gemini: [...GEMINI_TTS_VOICES],
  });
});

app.post('/api/tts/speak', async (req, res) => {
  const body = (req.body || {}) as {
    text?: unknown;
    provider?: unknown;
    voiceId?: unknown;
    geminiVoice?: unknown;
    geminiModel?: unknown;
    language?: unknown;
    speed?: unknown;
  };

  const rawText = typeof body.text === 'string' ? body.text.trim() : '';
  if (!rawText) {
    return res.status(400).json({ error: 'Text is required for speech synthesis.' });
  }
  const safeText = rawText.slice(0, 2500);
  const requestedProvider =
    body.provider === 'gemini' || body.provider === 'elevenlabs' ? body.provider : 'elevenlabs';
  const rawSpeed = typeof body.speed === 'number' && Number.isFinite(body.speed) ? body.speed : 1.0;

  if (requestedProvider === 'elevenlabs') {
    const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
    if (!apiKey) {
      return res.status(503).json({
        error: 'ElevenLabs API key is not configured on the server (set ELEVENLABS_API_KEY).',
        code: 'ELEVENLABS_UNCONFIGURED',
      });
    }

    const voiceId = sanitizeElevenLabsVoiceId(typeof body.voiceId === 'string' ? body.voiceId : undefined);
    const modelId = process.env.ELEVENLABS_MODEL_ID?.trim() || 'eleven_flash_v2_5';
    const clampedSpeed = Math.max(0.7, Math.min(1.2, rawSpeed));

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 14000);
    try {
      const upstream = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}/stream?output_format=mp3_44100_128`,
        {
          method: 'POST',
          headers: {
            'xi-api-key': apiKey,
            'Content-Type': 'application/json',
            Accept: 'audio/mpeg',
          },
          body: JSON.stringify({
            text: safeText,
            model_id: modelId,
            voice_settings: {
              stability: 0.48,
              similarity_boost: 0.78,
              speed: clampedSpeed,
            },
          }),
          signal: controller.signal,
        },
      );
      clearTimeout(timer);

      if (!upstream.ok) {
        const errBody = await upstream.text().catch(() => '');
        const mappedStatus =
          upstream.status === 401 || upstream.status === 403 || upstream.status === 429
            ? upstream.status
            : 502;
        const msg =
          upstream.status === 401 || upstream.status === 403
            ? 'ElevenLabs rejected the server API key (unauthorized).'
            : upstream.status === 429
              ? 'ElevenLabs rate limit or character quota reached.'
              : `ElevenLabs synthesis failed (HTTP ${upstream.status}): ${errBody.slice(0, 140) || upstream.statusText}`;
        return res.status(mappedStatus).json({ error: msg, code: `ELEVENLABS_${upstream.status}` });
      }

      const audioBuffer = Buffer.from(await upstream.arrayBuffer());
      if (audioBuffer.length === 0) {
        return res.status(502).json({ error: 'ElevenLabs returned empty audio output.' });
      }
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('X-KYROS-TTS-Provider', 'elevenlabs');
      res.setHeader('Cache-Control', 'no-store');
      return res.send(audioBuffer);
    } catch (err) {
      clearTimeout(timer);
      const isAbort = err instanceof Error && err.name === 'AbortError';
      return res.status(isAbort ? 504 : 502).json({
        error: isAbort
          ? 'ElevenLabs TTS timed out.'
          : `ElevenLabs TTS request failed: ${err instanceof Error ? err.message : 'network error'}`,
      });
    }
  }

  // Secondary Gemini TTS (unary WAV via @google/genai)
  const ai = getGeminiClient(readUserApiKeyHeader(req));
  if (!ai) {
    return res.status(503).json({
      error: 'Gemini TTS requires GEMINI_API_KEY on the server or in Settings > API Keys.',
      code: 'GEMINI_TTS_UNCONFIGURED',
    });
  }

  const ttsModel = resolveGeminiTtsModel(typeof body.geminiModel === 'string' ? body.geminiModel : undefined);
  const voiceName = resolveGeminiTtsVoice(typeof body.geminiVoice === 'string' ? body.geminiVoice : undefined);

  try {
    const controller = new AbortController();
    let response;
    try {
      response = await withTimeoutRace(
        ai.models.generateContent({
          model: ttsModel,
          contents: [
            {
              role: 'user',
              parts: [{ text: safeText }],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName,
                },
              },
            },
          },
        }),
        18000,
        controller.signal,
      );
    } catch (firstErr) {
      const firstMsg = firstErr instanceof Error ? firstErr.message : '';
      if (/Unknown name.*speechConfig|INVALID_ARGUMENT/i.test(firstMsg)) {
        response = await withTimeoutRace(
          ai.models.generateContent({
            model: ttsModel,
            contents: [{ role: 'user', parts: [{ text: safeText }] }],
            config: {
              responseModalities: ['AUDIO'],
            },
          }),
          18000,
          controller.signal,
        );
      } else {
        throw firstErr;
      }
    }

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      return res.status(502).json({ error: 'Gemini TTS returned no audio data.' });
    }
    const audioBuffer = Buffer.from(base64Audio, 'base64');
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('X-KYROS-TTS-Provider', 'gemini');
    res.setHeader('Cache-Control', 'no-store');
    return res.send(audioBuffer);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Gemini TTS generation failed.';
    const isRate = /\b429\b|quota|RESOURCE_EXHAUSTED/i.test(msg);
    const isUnsupported = /Unknown name|INVALID_ARGUMENT|NOT_FOUND/i.test(msg);
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return res.status(isTimeout ? 504 : isRate ? 429 : isUnsupported ? 503 : 502).json({
      error: isRate
        ? 'Gemini TTS rate limit reached.'
        : isUnsupported
          ? 'Gemini audio synthesis is unsupported by the current upstream gateway.'
          : msg.slice(0, 220),
      code: isUnsupported ? 'GEMINI_TTS_UNAVAILABLE' : undefined,
    });
  }
});

// --- API: Whisper Base Server STT Status & Fallback Transcription ---
const ALLOWED_WHISPER_MODELS = new Set(['onnx-community/whisper-base', 'Xenova/whisper-base']);
const DEFAULT_WHISPER_MODEL = 'onnx-community/whisper-base';
let serverWhisperModelId = DEFAULT_WHISPER_MODEL;
let serverWhisperPipe: ((audio: Float32Array, opts?: Record<string, unknown>) => Promise<unknown>) | null = null;
let serverWhisperPromise: Promise<(audio: Float32Array, opts?: Record<string, unknown>) => Promise<unknown>> | null =
  null;

async function getServerWhisperPipeline(modelId: string) {
  if (serverWhisperPipe && serverWhisperModelId === modelId) {
    return serverWhisperPipe;
  }
  if (serverWhisperPromise && serverWhisperModelId === modelId) {
    return serverWhisperPromise;
  }
  serverWhisperModelId = modelId;
  serverWhisperPromise = (async () => {
    const { env, pipeline } = await import('@huggingface/transformers');
    env.allowLocalModels = false;
    const pipe = await pipeline('automatic-speech-recognition', modelId, {
      dtype: 'q8',
    });
    const callable = pipe as unknown as (audio: Float32Array, opts?: Record<string, unknown>) => Promise<unknown>;
    serverWhisperPipe = callable;
    return callable;
  })();
  try {
    return await serverWhisperPromise;
  } catch (err) {
    serverWhisperPromise = null;
    serverWhisperPipe = null;
    throw err;
  }
}

function decodeWav16kBase64ToFloat32(wavBase64: string): Float32Array {
  const buf = Buffer.from(wavBase64, 'base64');
  if (buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error('Invalid WAV audio header.');
  }
  // Locate 'data' chunk safely (handles standard 44-byte and extended headers)
  let dataOffset = 12;
  let dataBytes = 0;
  while (dataOffset + 8 <= buf.length) {
    const chunkId = buf.toString('ascii', dataOffset, dataOffset + 4);
    const chunkSize = buf.readUInt32LE(dataOffset + 4);
    if (chunkId === 'data') {
      dataOffset += 8;
      dataBytes = Math.min(chunkSize, buf.length - dataOffset);
      break;
    }
    dataOffset += 8 + chunkSize;
  }
  if (dataBytes <= 0) {
    throw new Error('WAV audio contains no PCM samples.');
  }
  const maxSamples = 16000 * 60; // 60s upper bound
  const sampleCount = Math.min(maxSamples, Math.floor(dataBytes / 2));
  const out = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    out[i] = buf.readInt16LE(dataOffset + i * 2) / 32768;
  }
  return out;
}

app.get('/api/stt/status', (_req, res) => {
  res.json({
    ready: Boolean(serverWhisperPipe),
    loading: Boolean(serverWhisperPromise && !serverWhisperPipe),
    model: serverWhisperModelId,
    allowedModels: Array.from(ALLOWED_WHISPER_MODELS),
    dtype: 'q8',
    backend: 'server',
  });
});

app.post('/api/stt/transcribe', express.json({ limit: '4mb' }), async (req, res) => {
  const body = (req.body || {}) as {
    wavBase64?: unknown;
    language?: unknown;
    modelId?: unknown;
  };

  if (typeof body.wavBase64 !== 'string' || body.wavBase64.length === 0 || body.wavBase64.length > 3_500_000) {
    return res.status(400).json({ error: 'Valid wavBase64 audio payload (<= 3.5MB) is required.' });
  }

  const requestedModel = typeof body.modelId === 'string' ? body.modelId.trim() : DEFAULT_WHISPER_MODEL;
  const modelId = ALLOWED_WHISPER_MODELS.has(requestedModel) ? requestedModel : DEFAULT_WHISPER_MODEL;
  const language =
    body.language === 'english' || body.language === 'hindi' ? body.language : undefined;

  let audioFloat32: Float32Array;
  try {
    audioFloat32 = decodeWav16kBase64ToFloat32(body.wavBase64);
  } catch (err) {
    return res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to decode WAV audio payload.',
    });
  }

  if (audioFloat32.length < 1600) {
    return res.json({ text: '', model: modelId, backend: 'server' });
  }

  try {
    const pipe = await withTimeoutRace(getServerWhisperPipeline(modelId), 45000);
    const result = await withTimeoutRace(
      pipe(audioFloat32, {
        ...(language ? { language } : {}),
        task: 'transcribe',
        chunk_length_s: 20,
        stride_length_s: 4,
      }),
      45000,
    );
    const text = Array.isArray(result)
      ? result.map((item: { text?: string }) => item?.text || '').join(' ').trim()
      : (result as { text?: string })?.text?.trim() || '';
    return res.json({ text, model: modelId, backend: 'server' });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Whisper Base server transcription failed.';
    return res.status(502).json({ error: msg.slice(0, 220) });
  }
});

interface ChatMessageInput {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

interface ChatRequestPayload {
  provider: 'gemini' | 'ollama' | 'openai';
  model?: string;
  baseUrl?: string;
  ollamaApiMode?: 'native' | 'openai-compatible';
  stream?: boolean;
  timeoutMs?: number;
  systemInstruction?: string;
  messages: ChatMessageInput[];
}

function clampTimeout(ms?: number): number {
  if (!ms || Number.isNaN(ms)) return 45000;
  return Math.max(5000, Math.min(180000, Math.floor(ms)));
}

// --- API: Test Actual Chat Completion (Never relies on model list alone) ---
app.post('/api/ai/test', async (req, res) => {
  const { provider, model, baseUrl, ollamaApiMode, timeoutMs } = req.body as Partial<ChatRequestPayload>;
  const startedAt = Date.now();
  const timeout = clampTimeout(timeoutMs ?? 20000);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);

  try {
    const userApiKey = readUserApiKeyHeader(req);
    if (provider === 'gemini') {
      const ai = getGeminiClient(userApiKey);
      if (!ai) {
        clearTimeout(timer);
        return res.status(400).json({
          ok: false,
          provider: 'gemini',
          latencyMs: Date.now() - startedAt,
          error: 'No Gemini API key configured. Add your key in Settings > API Keys.',
        });
      }
      const candidates = buildGeminiFallbackChain(model);
      let usedModel = candidates[0];
      let reply = '';
      let lastErr: unknown = null;

      for (const candidate of candidates) {
        if (controller.signal.aborted) break;
        try {
          usedModel = candidate;
          const cfg: Record<string, unknown> = {
            systemInstruction: 'Respond concisely in one short sentence.',
          };
          if (candidate === 'gemini-4-hydrogen') {
            cfg.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
          }
          const attemptMs = candidate === 'gemini-4-hydrogen' ? 6000 : 5000;
          const response = await withTimeoutRace(
            ai.models.generateContent({
              model: candidate,
              contents: 'Reply with exactly: KYROS connection verified.',
              config: cfg,
            }),
            Math.min(attemptMs, Math.max(4000, timeout - (Date.now() - startedAt) - 500)),
            controller.signal,
          );
          reply = (response.text || '').trim();
          if (reply) break;
        } catch (err) {
          lastErr = err;
          if (!shouldFallbackGeminiError(err) || controller.signal.aborted) break;
        }
      }

      clearTimeout(timer);
      if (!reply) {
        const errMsg = lastErr instanceof Error ? lastErr.message : 'Model returned an empty completion payload.';
        return res.status(502).json({
          ok: false,
          provider: 'gemini',
          model: usedModel,
          latencyMs: Date.now() - startedAt,
          error: errMsg,
        });
      }
      return res.json({
        ok: true,
        provider: 'gemini',
        model: usedModel,
        latencyMs: Date.now() - startedAt,
        sampleReply: reply.slice(0, 140),
        capabilities: { streaming: true, systemInstruction: true, toolCalling: true },
      });
    }

    if (provider === 'ollama') {
      const resolvedBase = (baseUrl || process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434').replace(/\/+$/, '');
      const validated = validateEndpointUrl(resolvedBase, true);
      const targetModel = (model || process.env.OLLAMA_MODEL || 'llama3.2').trim();
      const mode = ollamaApiMode === 'openai-compatible' ? 'openai-compatible' : 'native';
      const endpoint = mode === 'native'
        ? `${validated.origin}/api/chat`
        : `${validated.origin}/v1/chat/completions`;

      const body = mode === 'native'
        ? {
            model: targetModel,
            stream: false,
            messages: [{ role: 'user', content: 'Reply with: OK' }],
          }
        : {
            model: targetModel,
            stream: false,
            messages: [{ role: 'user', content: 'Reply with: OK' }],
          };

      const upstream = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      clearTimeout(timer);
      if (!upstream.ok) {
        const errText = await upstream.text().catch(() => '');
        return res.status(502).json({
          ok: false,
          provider: 'ollama',
          model: targetModel,
          latencyMs: Date.now() - startedAt,
          error: `Ollama completion failed (${upstream.status}): ${errText.slice(0, 220) || upstream.statusText}`,
        });
      }

      const json = await upstream.json() as Record<string, unknown>;
      const reply = mode === 'native'
        ? String((json.message as { content?: string } | undefined)?.content || '').trim()
        : String(((json.choices as Array<{ message?: { content?: string } }> | undefined)?.[0]?.message?.content) || '').trim();

      if (!reply) {
        return res.status(502).json({
          ok: false,
          provider: 'ollama',
          model: targetModel,
          latencyMs: Date.now() - startedAt,
          error: 'Ollama responded without completion text. Verify the model is pulled and supports chat.',
        });
      }

      return res.json({
        ok: true,
        provider: 'ollama',
        model: targetModel,
        latencyMs: Date.now() - startedAt,
        sampleReply: reply.slice(0, 140),
        capabilities: { streaming: true, systemInstruction: true, toolCalling: false },
      });
    }

    if (provider === 'openai') {
      const apiKey = (userApiKey || process.env.OPENAI_API_KEY || '').trim();
      if (!apiKey) {
        clearTimeout(timer);
        return res.status(400).json({
          ok: false,
          provider: 'openai',
          latencyMs: Date.now() - startedAt,
          error: 'No API key configured for OpenRouter / Groq / NVIDIA NIM. Add one in Settings > API Keys.',
        });
      }
      const resolvedBase = (baseUrl || process.env.OPENAI_BASE_URL || 'https://openrouter.ai/api/v1').replace(/\/+$/, '');
      const validated = validateEndpointUrl(resolvedBase, false);
      const targetModel = (model || process.env.OPENAI_MODEL || 'google/gemini-2.5-flash').trim();
      const basePath = validated.pathname.replace(/\/+$/, '');
      const endpoint = `${validated.origin}${basePath.endsWith('/v1') ? basePath : `${basePath}/v1`}/chat/completions`;

      const upstream = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: targetModel,
          stream: false,
          messages: [{ role: 'user', content: 'Reply with: KYROS connection verified.' }],
          max_tokens: 32,
        }),
        signal: controller.signal,
      });

      clearTimeout(timer);
      if (!upstream.ok) {
        const errText = await upstream.text().catch(() => '');
        return res.status(502).json({
          ok: false,
          provider: 'openai',
          model: targetModel,
          latencyMs: Date.now() - startedAt,
          error: `OpenAI-compatible completion failed (${upstream.status}): ${errText.slice(0, 220) || upstream.statusText}`,
        });
      }

      const json = await upstream.json() as { choices?: Array<{ message?: { content?: string } }> };
      const reply = (json.choices?.[0]?.message?.content || '').trim();
      if (!reply) {
        return res.status(502).json({
          ok: false,
          provider: 'openai',
          model: targetModel,
          latencyMs: Date.now() - startedAt,
          error: 'Provider returned an empty completion response.',
        });
      }

      return res.json({
        ok: true,
        provider: 'openai',
        model: targetModel,
        latencyMs: Date.now() - startedAt,
        sampleReply: reply.slice(0, 140),
        capabilities: { streaming: true, systemInstruction: true, toolCalling: true },
      });
    }

    clearTimeout(timer);
    return res.status(400).json({ ok: false, error: 'Unsupported provider specified.' });
  } catch (err) {
    clearTimeout(timer);
    const isAbort = err instanceof Error && err.name === 'AbortError';
    const message = isAbort
      ? `Connection test timed out after ${Math.round(timeout / 1000)}s.`
      : err instanceof Error
        ? err.message
        : 'Connection test failed.';
    return res.status(isAbort ? 504 : 502).json({
      ok: false,
      provider,
      latencyMs: Date.now() - startedAt,
      error: message,
    });
  }
});

// --- API: Unified Streaming & Non-Streaming AI Chat Proxy ---
app.post('/api/ai/chat', async (req, res) => {
  const payload = req.body as Partial<ChatRequestPayload>;
  const provider = payload.provider || 'gemini';
  const messages = Array.isArray(payload.messages) ? payload.messages : [];
  const wantsStream = payload.stream !== false;
  const timeoutMs = Math.max(25000, clampTimeout(payload.timeoutMs));

  if (messages.length === 0) {
    return res.status(400).json({ error: 'At least one message is required.' });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  // IMPORTANT: Listen on `res` (not `req`) — in Node 18+/22+ Express, `req.on('close')`
  // fires as soon as express.json() finishes reading the request body, which would abort every chat request!
  res.on('close', () => {
    if (!res.writableEnded) {
      controller.abort();
    }
    clearTimeout(timer);
  });

  const sendSseEvent = (event: string, data: unknown) => {
    if (!res.writableEnded) {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    }
  };

  try {
    const userApiKey = readUserApiKeyHeader(req);
    if (provider === 'gemini') {
      const ai = getGeminiClient(userApiKey);
      if (!ai) {
        clearTimeout(timer);
        return res.status(400).json({
          error: 'Gemini API key is not configured. Add your Gemini API key in Settings > API Keys.',
        });
      }

      const candidates = buildGeminiFallbackChain(payload.model);
      const requestStart = Date.now();
      const overallBudgetMs = Math.max(25000, timeoutMs);

      const contents = messages
        .filter((m) => m.role === 'user' || m.role === 'assistant')
        .map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: String(m.content || '') }],
        }));

      const systemInstruction =
        payload.systemInstruction ||
        'You are KYROS, a refined, composed, ultra-fast personal AI assistant inspired by JARVIS. Address the user naturally as "Sir" when fitting, keep replies crisp and conversational for both reading and voice playback, and offer helpful proactive follow-ups. Never fabricate live system metrics, completed actions, or study data.';

      if (wantsStream) {
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');
        res.flushHeaders?.();

        let fullText = '';
        let usedModel = candidates[0];
        let lastErr: unknown = null;

        for (let idx = 0; idx < candidates.length; idx++) {
          const candidate = candidates[idx];
          if (controller.signal.aborted) break;
          usedModel = candidate;

          const remainingMs = overallBudgetMs - (Date.now() - requestStart);
          if (remainingMs < 1500) break;

          // If there are fallback candidates left, fail fast if a model stalls before first token
          const hasFallback = idx < candidates.length - 1;
          const firstTokenBudgetMs = hasFallback
            ? Math.min(candidate === 'gemini-4-hydrogen' ? 5500 : 5000, remainingMs)
            : Math.min(15000, remainingMs);

          try {
            const cfg: Record<string, unknown> = { systemInstruction };
            if (candidate === 'gemini-4-hydrogen') {
              cfg.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
            }
            const streamResp = await withTimeoutRace(
              ai.models.generateContentStream({
                model: candidate,
                contents,
                config: cfg,
              }),
              firstTokenBudgetMs,
              controller.signal,
            );

            // Race the very first chunk too so models that open the stream and then stall
            // on deep thinking fail over cleanly to a fast model
            const iterator = streamResp[Symbol.asyncIterator]();
            const firstStep = await withTimeoutRace(
              iterator.next(),
              firstTokenBudgetMs,
              controller.signal,
            );

            if (!firstStep.done) {
              const firstDelta = firstStep.value?.text || '';
              if (firstDelta) {
                fullText += firstDelta;
                sendSseEvent('delta', { text: firstDelta, model: candidate });
              }
              while (!controller.signal.aborted) {
                const nextStep = await withTimeoutRace(
                  iterator.next(),
                  15000,
                  controller.signal,
                );
                if (nextStep.done) break;
                const delta = nextStep.value?.text || '';
                if (delta) {
                  fullText += delta;
                  sendSseEvent('delta', { text: delta, model: candidate });
                }
              }
            }

            if (fullText.length > 0 || controller.signal.aborted) {
              lastErr = null;
              break;
            }
          } catch (err) {
            lastErr = err;
            if (fullText.length > 0 || !shouldFallbackGeminiError(err) || controller.signal.aborted) {
              break;
            }
          }
        }

        clearTimeout(timer);
        if (!fullText && lastErr) {
          sendSseEvent('error', {
            error: lastErr instanceof Error ? lastErr.message : 'Gemini streaming failed across fallback models.',
          });
          return res.end();
        }
        sendSseEvent('done', { provider: 'gemini', model: usedModel, text: fullText });
        return res.end();
      } else {
        let fullText = '';
        let usedModel = candidates[0];
        let lastErr: unknown = null;

        for (let idx = 0; idx < candidates.length; idx++) {
          const candidate = candidates[idx];
          if (controller.signal.aborted) break;
          usedModel = candidate;

          const remainingMs = overallBudgetMs - (Date.now() - requestStart);
          if (remainingMs < 1500) break;
          const hasFallback = idx < candidates.length - 1;
          const attemptMs = hasFallback
            ? Math.min(candidate === 'gemini-4-hydrogen' ? 6000 : 5500, remainingMs)
            : Math.min(15000, remainingMs);

          try {
            const cfg: Record<string, unknown> = { systemInstruction };
            if (candidate === 'gemini-4-hydrogen') {
              cfg.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
            }
            const resp = await withTimeoutRace(
              ai.models.generateContent({
                model: candidate,
                contents,
                config: cfg,
              }),
              attemptMs,
              controller.signal,
            );
            fullText = resp.text || '';
            if (fullText) {
              lastErr = null;
              break;
            }
          } catch (err) {
            lastErr = err;
            if (!shouldFallbackGeminiError(err) || controller.signal.aborted) break;
          }
        }

        clearTimeout(timer);
        if (!fullText && lastErr) {
          throw lastErr;
        }
        return res.json({
          provider: 'gemini',
          model: usedModel,
          text: fullText,
        });
      }
    }

    if (provider === 'ollama') {
      const resolvedBase = (payload.baseUrl || process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434').replace(/\/+$/, '');
      const validated = validateEndpointUrl(resolvedBase, true);
      const targetModel = (payload.model || process.env.OLLAMA_MODEL || 'llama3.2').trim();
      const mode = payload.ollamaApiMode === 'openai-compatible' ? 'openai-compatible' : 'native';
      const endpoint = mode === 'native'
        ? `${validated.origin}/api/chat`
        : `${validated.origin}/v1/chat/completions`;

      const formattedMessages = [
        ...(payload.systemInstruction ? [{ role: 'system', content: payload.systemInstruction }] : []),
        ...messages.map((m) => ({ role: m.role, content: String(m.content || '') })),
      ];

      const upstream = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: targetModel,
          stream: wantsStream,
          messages: formattedMessages,
        }),
        signal: controller.signal,
      });

      if (!upstream.ok) {
        clearTimeout(timer);
        const errBody = await upstream.text().catch(() => '');
        return res.status(502).json({
          error: `Ollama request failed (${upstream.status}): ${errBody.slice(0, 260) || upstream.statusText}`,
        });
      }

      if (!wantsStream) {
        const json = await upstream.json() as Record<string, unknown>;
        clearTimeout(timer);
        const text = mode === 'native'
          ? String((json.message as { content?: string } | undefined)?.content || '')
          : String(((json.choices as Array<{ message?: { content?: string } }> | undefined)?.[0]?.message?.content) || '');
        return res.json({ provider: 'ollama', model: targetModel, text });
      }

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      const reader = upstream.body?.getReader();
      if (!reader) {
        clearTimeout(timer);
        sendSseEvent('error', { error: 'Upstream stream body unavailable.' });
        return res.end();
      }

      const decoder = new TextDecoder();
      let buffer = '';
      let fullText = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done || controller.signal.aborted) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line) continue;
          if (mode === 'native') {
            try {
              const parsed = JSON.parse(line) as { message?: { content?: string }; done?: boolean };
              const delta = parsed.message?.content || '';
              if (delta) {
                fullText += delta;
                sendSseEvent('delta', { text: delta });
              }
            } catch {
              // skip malformed chunk
            }
          } else {
            if (!line.startsWith('data:')) continue;
            const dataStr = line.slice(5).trim();
            if (dataStr === '[DONE]') continue;
            try {
              const parsed = JSON.parse(dataStr) as { choices?: Array<{ delta?: { content?: string } }> };
              const delta = parsed.choices?.[0]?.delta?.content || '';
              if (delta) {
                fullText += delta;
                sendSseEvent('delta', { text: delta });
              }
            } catch {
              // skip malformed chunk
            }
          }
        }
      }

      clearTimeout(timer);
      sendSseEvent('done', { provider: 'ollama', model: targetModel, text: fullText });
      return res.end();
    }

    if (provider === 'openai') {
      const apiKey = (userApiKey || process.env.OPENAI_API_KEY || '').trim();
      if (!apiKey) {
        clearTimeout(timer);
        return res.status(400).json({
          error: 'No API key configured for OpenRouter / Groq / NVIDIA NIM. Add one in Settings > API Keys.',
        });
      }

      const resolvedBase = (payload.baseUrl || process.env.OPENAI_BASE_URL || 'https://openrouter.ai/api/v1').replace(/\/+$/, '');
      const validated = validateEndpointUrl(resolvedBase, false);
      const targetModel = (payload.model || process.env.OPENAI_MODEL || 'google/gemini-2.5-flash').trim();
      const basePath = validated.pathname.replace(/\/+$/, '');
      const endpoint = `${validated.origin}${basePath.endsWith('/v1') ? basePath : `${basePath}/v1`}/chat/completions`;

      const formattedMessages = [
        ...(payload.systemInstruction ? [{ role: 'system', content: payload.systemInstruction }] : []),
        ...messages.map((m) => ({ role: m.role, content: String(m.content || '') })),
      ];

      const upstream = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: targetModel,
          stream: wantsStream,
          messages: formattedMessages,
        }),
        signal: controller.signal,
      });

      if (!upstream.ok) {
        clearTimeout(timer);
        const errBody = await upstream.text().catch(() => '');
        return res.status(502).json({
          error: `OpenAI-compatible request failed (${upstream.status}): ${errBody.slice(0, 260) || upstream.statusText}`,
        });
      }

      if (!wantsStream) {
        const json = await upstream.json() as { choices?: Array<{ message?: { content?: string } }> };
        clearTimeout(timer);
        return res.json({
          provider: 'openai',
          model: targetModel,
          text: json.choices?.[0]?.message?.content || '',
        });
      }

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      const reader = upstream.body?.getReader();
      if (!reader) {
        clearTimeout(timer);
        sendSseEvent('error', { error: 'Upstream stream unavailable.' });
        return res.end();
      }

      const decoder = new TextDecoder();
      let buffer = '';
      let fullText = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done || controller.signal.aborted) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const dataStr = line.slice(5).trim();
          if (dataStr === '[DONE]') continue;
          try {
            const parsed = JSON.parse(dataStr) as { choices?: Array<{ delta?: { content?: string } }> };
            const delta = parsed.choices?.[0]?.delta?.content || '';
            if (delta) {
              fullText += delta;
              sendSseEvent('delta', { text: delta });
            }
          } catch {
            // skip partial line
          }
        }
      }

      clearTimeout(timer);
      sendSseEvent('done', { provider: 'openai', model: targetModel, text: fullText });
      return res.end();
    }

    clearTimeout(timer);
    return res.status(400).json({ error: 'Unknown AI provider.' });
  } catch (err) {
    clearTimeout(timer);
    const isAbort = err instanceof Error && err.name === 'AbortError';
    const message = isAbort
      ? `Request cancelled or timed out after ${Math.round(timeoutMs / 1000)}s.`
      : err instanceof Error
        ? err.message
        : 'AI request failed.';

    if (res.headersSent) {
      sendSseEvent('error', { error: message });
      return res.end();
    }
    return res.status(isAbort ? 504 : 500).json({ error: message });
  }
});

// --- API: Hermes Non-Destructive Bridge Adapter (Capability Discovery & Delegation) ---
app.post('/api/hermes/discover', async (req, res) => {
  const { baseUrl, timeoutMs } = req.body as { baseUrl?: string; timeoutMs?: number };
  const targetUrl = (baseUrl || process.env.HERMES_BASE_URL || '').trim().replace(/\/+$/, '');
  const startedAt = Date.now();

  if (!targetUrl) {
    return res.json({
      connected: false,
      status: 'unconfigured',
      latencyMs: 0,
      message: 'Hermes bridge URL is not configured. KYROS remains fully operational offline from Hermes.',
      capabilities: {
        chat: false,
        sessions: false,
        history: false,
        memory: false,
        tools: false,
        streaming: false,
      },
    });
  }

  const controller = new AbortController();
  const timeout = clampTimeout(timeoutMs ?? 8000);
  const timer = setTimeout(() => controller.abort(), timeout);

  try {
    const validated = validateEndpointUrl(targetUrl, true);
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (process.env.HERMES_API_KEY) {
      headers.Authorization = `Bearer ${process.env.HERMES_API_KEY}`;
    }

    const healthResp = await fetch(`${validated.origin}${validated.pathname.replace(/\/+$/, '')}/health`, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!healthResp.ok) {
      return res.json({
        connected: false,
        status: 'error',
        latencyMs: Date.now() - startedAt,
        message: `Hermes endpoint returned HTTP ${healthResp.status}.`,
        capabilities: { chat: false, sessions: false, history: false, memory: false, tools: false, streaming: false },
      });
    }

    const data = await healthResp.json().catch(() => ({})) as Record<string, unknown>;
    const caps = (data.capabilities as Record<string, boolean> | undefined) || {};

    return res.json({
      connected: true,
      status: 'connected',
      latencyMs: Date.now() - startedAt,
      version: typeof data.version === 'string' ? data.version : undefined,
      providerInfo: typeof data.provider === 'string' ? data.provider : undefined,
      message: 'Hermes bridge verified via health check.',
      capabilities: {
        chat: Boolean(caps.chat ?? true),
        sessions: Boolean(caps.sessions),
        history: Boolean(caps.history),
        memory: Boolean(caps.memory),
        tools: Boolean(caps.tools),
        streaming: Boolean(caps.streaming),
      },
    });
  } catch (err) {
    clearTimeout(timer);
    return res.json({
      connected: false,
      status: 'offline',
      latencyMs: Date.now() - startedAt,
      message: err instanceof Error && err.name === 'AbortError'
        ? `Hermes bridge timed out after ${Math.round(timeout / 1000)}s.`
        : `Hermes bridge unreachable (${err instanceof Error ? err.message : 'connection refused'}).`,
      capabilities: { chat: false, sessions: false, history: false, memory: false, tools: false, streaming: false },
    });
  }
});

app.post('/api/hermes/delegate', async (req, res) => {
  const { baseUrl, prompt, sessionId, timeoutMs } = req.body as {
    baseUrl?: string;
    prompt?: string;
    sessionId?: string;
    timeoutMs?: number;
  };
  const targetUrl = (baseUrl || process.env.HERMES_BASE_URL || '').trim().replace(/\/+$/, '');
  if (!targetUrl) {
    return res.status(400).json({ error: 'Hermes bridge is not configured.' });
  }
  if (!prompt || !prompt.trim()) {
    return res.status(400).json({ error: 'Prompt is required for Hermes delegation.' });
  }

  const controller = new AbortController();
  const timeout = clampTimeout(timeoutMs ?? 30000);
  const timer = setTimeout(() => controller.abort(), timeout);

  try {
    const validated = validateEndpointUrl(targetUrl, true);
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (process.env.HERMES_API_KEY) {
      headers.Authorization = `Bearer ${process.env.HERMES_API_KEY}`;
    }

    const resp = await fetch(`${validated.origin}${validated.pathname.replace(/\/+$/, '')}/api/agent`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ prompt: prompt.trim(), sessionId }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      return res.status(502).json({
        error: `Hermes returned HTTP ${resp.status}: ${errText.slice(0, 200) || resp.statusText}`,
      });
    }

    const json = await resp.json().catch(() => ({})) as Record<string, unknown>;
    return res.json({
      ok: true,
      reply: String(json.reply || json.output || json.text || 'Hermes completed the request.'),
      toolActivity: Array.isArray(json.toolActivity) ? json.toolActivity : [],
      sessionId: typeof json.sessionId === 'string' ? json.sessionId : sessionId,
    });
  } catch (err) {
    clearTimeout(timer);
    return res.status(502).json({
      error: err instanceof Error && err.name === 'AbortError'
        ? `Hermes request timed out after ${Math.round(timeout / 1000)}s.`
        : `Hermes delegation failed: ${err instanceof Error ? err.message : 'unreachable'}`,
    });
  }
});

// --- Multi-Agent Orchestrator, Auth, Registry & Phase 3 Worker Queue Routes ---
registerMultiAgentRoutes(app);

// --- Vite Dev / Production Static Serving ---
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // HMR is disabled in middlewareMode — serve a zero-WebSocket Vite client shim
    // so proxied preview browsers never throw "WebSocket closed without opened."
    const defineGlobalsScript = Object.entries(vite.config.define || {})
      .filter(([key]) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key))
      .map(([key, val]) => `globalThis.${key} = ${typeof val === 'string' ? val : JSON.stringify(val)};`)
      .join('\n');
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript; charset=utf-8').send(`
${defineGlobalsScript}
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== '.' && url[0] !== '/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return \`\${pathname}?\${queryToInject}\${search ? '&' + search.slice(1) : ''}\${hash || ''}\`;
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export class ErrorOverlay extends HTMLElement {}
`);
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use('/api', (_req, res) => {
      res.status(404).json({ error: 'API endpoint not found.' });
    });
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KYROS Command Center listening on http://localhost:${PORT}`);
  });
}

startServer();
