import { env, pipeline, type AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers';

env.allowLocalModels = false;
if ('useBrowserCache' in env) {
  (env as { useBrowserCache?: boolean }).useBrowserCache = true;
}

const DEFAULT_MODEL_ID = 'onnx-community/whisper-base';

type WorkerBackend = 'webgpu' | 'wasm';

interface LoadedPipeline {
  modelId: string;
  backend: WorkerBackend;
  pipe: AutomaticSpeechRecognitionPipeline;
}

let loadedPromise: Promise<LoadedPipeline> | null = null;
let loadedModelId = '';

async function detectPreferredBackend(): Promise<WorkerBackend> {
  try {
    const nav = self.navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown | null> } };
    if (nav?.gpu) {
      const adapter = await nav.gpu.requestAdapter();
      if (adapter) return 'webgpu';
    }
  } catch {
    // WebGPU unavailable — fall back cleanly to WASM
  }
  return 'wasm';
}

function postStatus(payload: {
  state: 'idle' | 'loading' | 'ready' | 'transcribing' | 'error';
  progress: number;
  modelId: string;
  backend?: WorkerBackend;
  message: string;
}) {
  self.postMessage({ type: 'status', ...payload });
}

async function getWhisperPipeline(requestedModelId?: string): Promise<LoadedPipeline> {
  const modelId = requestedModelId || DEFAULT_MODEL_ID;
  if (loadedPromise && loadedModelId === modelId) {
    return loadedPromise;
  }

  loadedModelId = modelId;
  loadedPromise = (async () => {
    const preferred = await detectPreferredBackend();
    const backendsToTry: WorkerBackend[] = preferred === 'webgpu' ? ['webgpu', 'wasm'] : ['wasm'];
    let lastError: unknown = null;

    for (const backend of backendsToTry) {
      try {
        postStatus({
          state: 'loading',
          progress: 8,
          modelId,
          backend,
          message: `Initializing ${modelId} (${backend.toUpperCase()} q8)...`,
        });

        const pipe = (await pipeline('automatic-speech-recognition', modelId, {
          dtype: 'q8',
          device: backend,
          progress_callback: (info: { status?: string; progress?: number; file?: string }) => {
            if (info?.status === 'progress' && typeof info.progress === 'number') {
              const pct = Math.max(8, Math.min(98, Math.round(info.progress)));
              postStatus({
                state: 'loading',
                progress: pct,
                modelId,
                backend,
                message: `Downloading Whisper Base (${pct}%)...`,
              });
            }
          },
        })) as AutomaticSpeechRecognitionPipeline;

        postStatus({
          state: 'ready',
          progress: 100,
          modelId,
          backend,
          message: `Whisper Base ready (${backend.toUpperCase()})`,
        });
        return { modelId, backend, pipe };
      } catch (err) {
        lastError = err;
      }
    }

    loadedPromise = null;
    loadedModelId = '';
    throw lastError instanceof Error ? lastError : new Error('Failed to load Whisper Base model.');
  })();

  return loadedPromise;
}

self.onmessage = async (event: MessageEvent<Record<string, unknown>>) => {
  const data = event.data || {};
  const id = typeof data.id === 'number' ? data.id : -1;
  const type = typeof data.type === 'string' ? data.type : '';
  const modelId = typeof data.modelId === 'string' ? data.modelId : DEFAULT_MODEL_ID;

  try {
    if (type === 'preload') {
      const loaded = await getWhisperPipeline(modelId);
      self.postMessage({ id, type: 'result', text: '', backend: loaded.backend });
      return;
    }

    if (type === 'transcribe') {
      const audio = data.audio;
      if (!(audio instanceof Float32Array) || audio.length === 0) {
        self.postMessage({ id, type: 'result', text: '', backend: 'wasm' });
        return;
      }

      const loaded = await getWhisperPipeline(modelId);
      postStatus({
        state: 'transcribing',
        progress: 100,
        modelId: loaded.modelId,
        backend: loaded.backend,
        message: 'Transcribing speech with Whisper Base...',
      });

      const language = typeof data.language === 'string' && data.language ? data.language : undefined;
      const result = await loaded.pipe(audio, {
        ...(language ? { language } : {}),
        task: 'transcribe',
        chunk_length_s: 20,
        stride_length_s: 4,
      });

      const text = Array.isArray(result)
        ? result.map((item) => item?.text || '').join(' ').trim()
        : (result as { text?: string })?.text?.trim() || '';

      postStatus({
        state: 'ready',
        progress: 100,
        modelId: loaded.modelId,
        backend: loaded.backend,
        message: `Whisper Base ready (${loaded.backend.toUpperCase()})`,
      });
      self.postMessage({ id, type: 'result', text, backend: loaded.backend });
      return;
    }

    self.postMessage({ id, type: 'error', error: `Unsupported worker message type: ${type}` });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Whisper Base inference failed.';
    postStatus({
      state: 'error',
      progress: 0,
      modelId,
      message,
    });
    self.postMessage({ id, type: 'error', error: message });
  }
};
