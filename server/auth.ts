import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import type { AuthSessionStatus } from '../src/types/agents';

interface PersistedAuthRecord {
  saltHex: string;
  hashHex: string;
  claimedAt: number;
}

interface ActiveSession {
  token: string;
  createdAt: number;
  expiresAt: number;
}

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

export class KyrosAuthManager {
  private readonly authFilePath: string;
  private sessions = new Map<string, ActiveSession>();
  private claimedAuth: PersistedAuthRecord | null = null;

  constructor(dataDir: string) {
    this.authFilePath = path.join(dataDir, 'auth.json');
    this.loadClaimedAuth();
  }

  private loadClaimedAuth() {
    try {
      if (fs.existsSync(this.authFilePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.authFilePath, 'utf8')) as PersistedAuthRecord;
        if (parsed.saltHex && parsed.hashHex) {
          this.claimedAuth = parsed;
        }
      }
    } catch {
      this.claimedAuth = null;
    }
  }

  private saveClaimedAuth(record: PersistedAuthRecord) {
    const dir = path.dirname(this.authFilePath);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const tmp = `${this.authFilePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(record, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, this.authFilePath);
    this.claimedAuth = record;
  }

  private getEnvPasscode(): string | null {
    const val = process.env.KYROS_ADMIN_PASSCODE?.trim();
    return val && val.length >= 4 ? val : null;
  }

  getMode(): AuthSessionStatus['mode'] {
    if (this.getEnvPasscode()) return 'env-passcode';
    if (this.claimedAuth) return 'claimed-passcode';
    return 'setup-required';
  }

  private hashPasscode(passcode: string, saltHex: string): string {
    return crypto.scryptSync(passcode, Buffer.from(saltHex, 'hex'), 32).toString('hex');
  }

  private timingSafeEqualStr(a: string, b: string): boolean {
    const bufA = Buffer.from(a, 'utf8');
    const bufB = Buffer.from(b, 'utf8');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  }

  claimInitialPasscode(passcode: string): { ok: true; token: string; expiresAt: number } | { ok: false; error: string } {
    if (this.getMode() !== 'setup-required') {
      return { ok: false, error: 'Admin passcode is already configured. Sign in instead.' };
    }
    const clean = passcode.trim();
    if (clean.length < 6 || clean.length > 128) {
      return { ok: false, error: 'Passcode must be between 6 and 128 characters.' };
    }
    const saltHex = crypto.randomBytes(16).toString('hex');
    const hashHex = this.hashPasscode(clean, saltHex);
    this.saveClaimedAuth({ saltHex, hashHex, claimedAt: Date.now() });
    const session = this.issueSession();
    return { ok: true, token: session.token, expiresAt: session.expiresAt };
  }

  login(passcode: string): { ok: true; token: string; expiresAt: number } | { ok: false; error: string } {
    const mode = this.getMode();
    if (mode === 'setup-required') {
      return { ok: false, error: 'Initial admin setup required before login.' };
    }
    const clean = passcode.trim();
    if (!clean) {
      return { ok: false, error: 'Passcode is required.' };
    }

    let valid = false;
    const envPass = this.getEnvPasscode();
    if (envPass) {
      valid = this.timingSafeEqualStr(clean, envPass);
    } else if (this.claimedAuth) {
      const candidateHash = this.hashPasscode(clean, this.claimedAuth.saltHex);
      valid = this.timingSafeEqualStr(candidateHash, this.claimedAuth.hashHex);
    }

    if (!valid) {
      return { ok: false, error: 'Invalid admin passcode.' };
    }
    const session = this.issueSession();
    return { ok: true, token: session.token, expiresAt: session.expiresAt };
  }

  private issueSession(): ActiveSession {
    this.pruneExpiredSessions();
    const now = Date.now();
    const session: ActiveSession = {
      token: crypto.randomBytes(32).toString('hex'),
      createdAt: now,
      expiresAt: now + SESSION_TTL_MS,
    };
    this.sessions.set(session.token, session);
    return session;
  }

  private pruneExpiredSessions() {
    const now = Date.now();
    for (const [token, sess] of this.sessions.entries()) {
      if (sess.expiresAt <= now) {
        this.sessions.delete(token);
      }
    }
  }

  extractBearerToken(req: Request): string | null {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) return null;
    const token = header.slice(7).trim();
    return token.length > 0 ? token : null;
  }

  verifySessionToken(token: string | null): ActiveSession | null {
    if (!token) return null;
    this.pruneExpiredSessions();
    const sess = this.sessions.get(token);
    if (!sess) return null;
    if (sess.expiresAt <= Date.now()) {
      this.sessions.delete(token);
      return null;
    }
    return sess;
  }

  revokeSessionToken(token: string | null): void {
    if (token) this.sessions.delete(token);
  }

  getStatus(req: Request): AuthSessionStatus {
    const mode = this.getMode();
    const session = this.verifySessionToken(this.extractBearerToken(req));
    return {
      mode,
      authenticated: Boolean(session),
      expiresAt: session?.expiresAt,
    };
  }

  requireAdmin = (req: Request, res: Response, next: NextFunction): void => {
    const session = this.verifySessionToken(this.extractBearerToken(req));
    if (!session) {
      res.status(401).json({
        error: 'Admin session required. Unlock KYROS Operator Mode in the Agents panel or Settings.',
        authMode: this.getMode(),
      });
      return;
    }
    next();
  };
}

export function hashSecretToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

export function verifySecretTokenHash(rawToken: string, expectedHashHex: string): boolean {
  const actual = Buffer.from(hashSecretToken(rawToken), 'hex');
  const expected = Buffer.from(expectedHashHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

export function generatePairingCode(): string {
  // Easy-to-type 8-char uppercase alphanumeric code (excludes ambiguous 0/O/1/I)
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const rand = crypto.randomBytes(8);
  let out = '';
  for (let i = 0; i < 8; i++) {
    out += alphabet[rand[i] % alphabet.length];
  }
  return `${out.slice(0, 4)}-${out.slice(4)}`;
}

// Sliding-window rate limiter per IP
export function createRateLimiter(options: { windowMs: number; maxRequests: number }) {
  const buckets = new Map<string, number[]>();
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const cutoff = now - options.windowMs;
    const timestamps = (buckets.get(key) || []).filter((t) => t > cutoff);
    if (timestamps.length >= options.maxRequests) {
      res.status(429).json({
        error: 'Too many requests. Please wait a moment before trying again.',
      });
      return;
    }
    timestamps.push(now);
    buckets.set(key, timestamps);
    next();
  };
}

export function redactSensitiveText(text: string): string {
  return text
    .replace(/(AIza[0-9A-Za-z_-]{20,})/g, '[REDACTED_KEY]')
    .replace(/(sk-[0-9A-Za-z_-]{16,})/g, '[REDACTED_KEY]')
    .replace(/(Bearer\s+[0-9A-Za-z._-]{16,})/gi, 'Bearer [REDACTED]');
}
