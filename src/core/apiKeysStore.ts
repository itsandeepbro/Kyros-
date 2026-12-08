import type { AIProviderId, ApiKeyVault } from '../types/kyros';

export const API_KEYS_STORAGE_KEY = 'kyros_api_keys_v1';

export const EMPTY_API_KEY_VAULT: ApiKeyVault = {
  gemini: '',
  openrouter: '',
  nvidia: '',
  groq: '',
};

interface CapacitorPreferencesPlugin {
  get(opts: { key: string }): Promise<{ value: string | null }>;
  set(opts: { key: string; value: string }): Promise<void>;
  remove?(opts: { key: string }): Promise<void>;
}

function getCapacitorPreferences(): CapacitorPreferencesPlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (
    window as Window & {
      Capacitor?: {
        Plugins?: {
          Preferences?: CapacitorPreferencesPlugin;
          Storage?: CapacitorPreferencesPlugin;
        };
      };
    }
  ).Capacitor;
  return cap?.Plugins?.Preferences || cap?.Plugins?.Storage || null;
}

export function sanitizeApiKeyVault(raw: unknown): ApiKeyVault {
  if (!raw || typeof raw !== 'object') {
    return { ...EMPTY_API_KEY_VAULT };
  }
  const obj = raw as Record<string, unknown>;
  return {
    gemini: typeof obj.gemini === 'string' ? obj.gemini.trim() : '',
    openrouter: typeof obj.openrouter === 'string' ? obj.openrouter.trim() : '',
    nvidia: typeof obj.nvidia === 'string' ? obj.nvidia.trim() : '',
    groq: typeof obj.groq === 'string' ? obj.groq.trim() : '',
  };
}

export function loadApiKeysSync(): ApiKeyVault {
  if (typeof localStorage === 'undefined') {
    return { ...EMPTY_API_KEY_VAULT };
  }
  try {
    const raw = localStorage.getItem(API_KEYS_STORAGE_KEY);
    if (!raw) return { ...EMPTY_API_KEY_VAULT };
    return sanitizeApiKeyVault(JSON.parse(raw));
  } catch {
    return { ...EMPTY_API_KEY_VAULT };
  }
}

export async function loadApiKeys(): Promise<ApiKeyVault> {
  const prefs = getCapacitorPreferences();
  if (prefs) {
    try {
      const res = await prefs.get({ key: API_KEYS_STORAGE_KEY });
      if (res?.value) {
        const parsed = sanitizeApiKeyVault(JSON.parse(res.value));
        // Mirror to localStorage for instant sync reads
        try {
          localStorage.setItem(API_KEYS_STORAGE_KEY, JSON.stringify(parsed));
        } catch {
          // ignore
        }
        return parsed;
      }
    } catch {
      // fall through to localStorage
    }
  }
  return loadApiKeysSync();
}

export async function saveApiKeys(keys: ApiKeyVault): Promise<ApiKeyVault> {
  const clean = sanitizeApiKeyVault(keys);
  const serialized = JSON.stringify(clean);

  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(API_KEYS_STORAGE_KEY, serialized);
    } catch {
      // ignore storage quota errors
    }
  }

  const prefs = getCapacitorPreferences();
  if (prefs) {
    try {
      await prefs.set({ key: API_KEYS_STORAGE_KEY, value: serialized });
    } catch {
      // ignore native bridge write error
    }
  }

  return clean;
}

export function exportApiKeysJson(keys: ApiKeyVault): string {
  const clean = sanitizeApiKeyVault(keys);
  return JSON.stringify(
    {
      format: 'kyros-api-keys-v1',
      exportedAt: new Date().toISOString(),
      apiKeys: clean,
    },
    null,
    2,
  );
}

export function parseApiKeysJson(jsonText: string): ApiKeyVault {
  const parsed = JSON.parse(jsonText) as Record<string, unknown>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid API keys JSON format.');
  }
  const candidate =
    parsed.apiKeys && typeof parsed.apiKeys === 'object' ? parsed.apiKeys : parsed;
  const vault = sanitizeApiKeyVault(candidate);
  const hasAnyField =
    'gemini' in (candidate as Record<string, unknown>) ||
    'openrouter' in (candidate as Record<string, unknown>) ||
    'nvidia' in (candidate as Record<string, unknown>) ||
    'groq' in (candidate as Record<string, unknown>);
  if (!hasAnyField) {
    throw new Error('JSON does not contain valid KYROS API key fields (gemini, openrouter, nvidia, groq).');
  }
  return vault;
}

export type ResolvedKeySource = 'gemini' | 'openrouter' | 'nvidia' | 'groq' | 'none';

export function resolveApiKeyForRequest(
  provider: AIProviderId,
  baseUrl: string | undefined,
  keys?: ApiKeyVault,
): { key: string; source: ResolvedKeySource } {
  const vault = sanitizeApiKeyVault(keys || loadApiKeysSync());

  if (provider === 'gemini') {
    return vault.gemini
      ? { key: vault.gemini, source: 'gemini' }
      : { key: '', source: 'none' };
  }

  if (provider === 'openai') {
    const urlLower = (baseUrl || '').toLowerCase();
    if (urlLower.includes('openrouter.ai') && vault.openrouter) {
      return { key: vault.openrouter, source: 'openrouter' };
    }
    if (urlLower.includes('nvidia.com') && vault.nvidia) {
      return { key: vault.nvidia, source: 'nvidia' };
    }
    if (urlLower.includes('groq.com') && vault.groq) {
      return { key: vault.groq, source: 'groq' };
    }
    // Fallback order when user enters a generic OpenAI-compatible URL
    if (vault.openrouter) return { key: vault.openrouter, source: 'openrouter' };
    if (vault.groq) return { key: vault.groq, source: 'groq' };
    if (vault.nvidia) return { key: vault.nvidia, source: 'nvidia' };
  }

  return { key: '', source: 'none' };
}

export function countConfiguredApiKeys(keys: ApiKeyVault): number {
  const clean = sanitizeApiKeyVault(keys);
  return [clean.gemini, clean.openrouter, clean.nvidia, clean.groq].filter(Boolean).length;
}
