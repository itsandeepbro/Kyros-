/**
 * KYROS Official Google Calendar & YouTube Integration Layer
 *
 * - Uses client-side Firebase Authentication with GoogleAuthProvider for official
 *   Google Calendar OAuth (`https://www.googleapis.com/auth/calendar.events`).
 * - Access tokens are cached STRICTLY IN MEMORY (never stored in localStorage or
 *   sessionStorage) and automatically cleared on sign-out via onAuthStateChanged.
 * - All external writes/deletes (creating/updating/deleting Google Calendar events,
 *   or any future YouTube metadata/upload action) MUST be gated behind explicit
 *   user confirmation in the UI before calling these mutation helpers.
 * - Never fabricates API responses or pretends OAuth is active when disconnected.
 */

import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import type { CalendarEvent, YouTubeChannelSnapshot } from '../types/creatorLife';

export const GOOGLE_CALENDAR_SCOPES = ['https://www.googleapis.com/auth/calendar.events'] as const;
export const YOUTUBE_READONLY_SCOPES = ['https://www.googleapis.com/auth/youtube.readonly'] as const;

let firebaseAppInstance: FirebaseApp | null = null;
let firebaseAuthInstance: Auth | null = null;

// Strictly in-memory OAuth access token cache (never written to localStorage/sessionStorage)
let cachedCalendarAccessToken: string | null = null;
let cachedCalendarUser: User | null = null;
let cachedYouTubeAccessToken: string | null = null;
let isSigningIn = false;

export interface GoogleAuthSession {
  user: User;
  accessToken: string;
  email: string;
  displayName: string;
}

function ensureFirebaseAuth(): Auth {
  if (firebaseAuthInstance) return firebaseAuthInstance;
  if (typeof window === 'undefined') {
    throw new Error('Google sign-in is only available in a browser runtime.');
  }
  firebaseAppInstance = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  firebaseAuthInstance = getAuth(firebaseAppInstance);
  return firebaseAuthInstance;
}

export function initGoogleWorkspaceAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthDisconnected?: () => void,
): () => void {
  if (typeof window === 'undefined') return () => {};
  try {
    const auth = ensureFirebaseAuth();
    return onAuthStateChanged(auth, (user) => {
      if (user && cachedCalendarAccessToken) {
        cachedCalendarUser = user;
        onAuthSuccess?.(user, cachedCalendarAccessToken);
      } else if (!isSigningIn) {
        cachedCalendarAccessToken = null;
        cachedCalendarUser = null;
        onAuthDisconnected?.();
      }
    });
  } catch {
    onAuthDisconnected?.();
    return () => {};
  }
}

export async function signInGoogleCalendar(): Promise<GoogleAuthSession> {
  const auth = ensureFirebaseAuth();
  const provider = new GoogleAuthProvider();
  for (const scope of GOOGLE_CALENDAR_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({ prompt: 'consent' });

  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google sign-in succeeded, but no Calendar access token was returned. Please try again.');
    }
    cachedCalendarAccessToken = credential.accessToken;
    cachedCalendarUser = result.user;
    return {
      user: result.user,
      accessToken: credential.accessToken,
      email: result.user.email || '',
      displayName: result.user.displayName || result.user.email || 'Google Account',
    };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/popup-closed-by-user') {
      throw new Error('Sign-in popup was closed before completing Google Calendar authorization.');
    }
    if (code === 'auth/popup-blocked') {
      throw new Error('Sign-in popup was blocked by the browser. Allow popups for KYROS and retry.');
    }
    throw new Error(err instanceof Error ? err.message : 'Google Calendar authorization failed.');
  } finally {
    isSigningIn = false;
  }
}

export async function disconnectGoogleCalendar(): Promise<void> {
  cachedCalendarAccessToken = null;
  cachedCalendarUser = null;
  try {
    const auth = ensureFirebaseAuth();
    await signOut(auth);
  } catch {
    // Ignore sign-out errors if Firebase wasn't initialized
  }
}

export function getGoogleCalendarAccessToken(): string | null {
  return cachedCalendarAccessToken;
}

export function getGoogleCalendarUser(): User | null {
  return cachedCalendarUser;
}

export function getYouTubeAccessToken(): string | null {
  return cachedYouTubeAccessToken;
}

/**
 * Sets an authorized YouTube OAuth bearer token strictly in memory for the current session.
 * Never persisted to localStorage, GitHub, or disk.
 */
export function setYouTubeSessionToken(token: string | null): void {
  cachedYouTubeAccessToken = token && token.trim() ? token.trim() : null;
}

export function disconnectYouTubeSession(): void {
  cachedYouTubeAccessToken = null;
}

async function handleGoogleApiResponse<T>(res: Response, serviceLabel: string): Promise<T> {
  if (res.status === 401) {
    if (serviceLabel === 'Google Calendar') {
      cachedCalendarAccessToken = null;
    } else if (serviceLabel === 'YouTube Data API') {
      cachedYouTubeAccessToken = null;
    }
    throw new Error(`${serviceLabel} access token expired or was revoked. Please sign in again.`);
  }
  if (res.status === 403) {
    const body = await res.json().catch(() => ({})) as { error?: { message?: string } };
    const reason = body.error?.message || 'Required OAuth permission scope or API enablement is missing.';
    throw new Error(`${serviceLabel} permission error (403): ${reason}`);
  }
  if (res.status === 429) {
    throw new Error(`${serviceLabel} rate limit reached (429). Please wait a moment and retry.`);
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`${serviceLabel} request failed (HTTP ${res.status}): ${text.slice(0, 180) || res.statusText}`);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

interface GoogleCalendarApiItem {
  id: string;
  summary?: string;
  description?: string;
  location?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
}

function parseGoogleDateTime(isoOrDate?: string, fallbackTime = '09:00'): { date: string; time: string } {
  if (!isoOrDate) {
    const today = new Date().toISOString().slice(0, 10);
    return { date: today, time: fallbackTime };
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrDate)) {
    return { date: isoOrDate, time: fallbackTime };
  }
  const dt = new Date(isoOrDate);
  if (Number.isNaN(dt.getTime())) {
    return { date: new Date().toISOString().slice(0, 10), time: fallbackTime };
  }
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return { date: `${y}-${m}-${d}`, time: `${hh}:${mm}` };
}

export async function fetchGoogleCalendarEvents(daysAhead = 30): Promise<CalendarEvent[]> {
  const token = cachedCalendarAccessToken;
  if (!token) {
    throw new Error('Google Calendar is not connected. Sign in with Google first.');
  }
  const timeMin = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const timeMax = new Date(Date.now() + daysAhead * 86_400_000).toISOString();
  const url =
    `https://www.googleapis.com/calendar/v3/calendars/primary/events` +
    `?singleEvents=true&orderBy=startTime&maxResults=100` +
    `&timeMin=${encodeURIComponent(timeMin)}&timeMax=${encodeURIComponent(timeMax)}`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await handleGoogleApiResponse<{ items?: GoogleCalendarApiItem[] }>(res, 'Google Calendar');
  const items = Array.isArray(data?.items) ? data.items : [];
  const now = Date.now();

  return items.map((item) => {
    const start = parseGoogleDateTime(item.start?.dateTime || item.start?.date, '09:00');
    const end = parseGoogleDateTime(item.end?.dateTime || item.end?.date, '10:00');
    const title = (item.summary || '(Untitled Event)').trim();
    return {
      id: `gcal-${item.id}`,
      title,
      date: start.date,
      startTime: start.time,
      endTime: end.time,
      description: item.description,
      location: item.location,
      source: 'google' as const,
      googleEventId: item.id,
      dedupeKey: `google:${item.id}`,
      createdAt: now,
      updatedAt: now,
    };
  });
}

/**
 * Creates a Google Calendar event. Caller MUST confirm with user before invoking.
 */
export async function createGoogleCalendarEvent(event: {
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  description?: string;
}): Promise<{ id: string; htmlLink?: string }> {
  const token = cachedCalendarAccessToken;
  if (!token) {
    throw new Error('Google Calendar is not connected.');
  }
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const body = {
    summary: event.title,
    description: event.description || 'Scheduled via KYROS Calendar Agent',
    start: { dateTime: `${event.date}T${event.startTime}:00`, timeZone: tz },
    end: { dateTime: `${event.date}T${event.endTime}:00`, timeZone: tz },
  };
  const res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  return handleGoogleApiResponse<{ id: string; htmlLink?: string }>(res, 'Google Calendar');
}

/**
 * Deletes a Google Calendar event. Caller MUST confirm with user before invoking.
 */
export async function deleteGoogleCalendarEvent(googleEventId: string): Promise<void> {
  const token = cachedCalendarAccessToken;
  if (!token) {
    throw new Error('Google Calendar is not connected.');
  }
  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(googleEventId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    },
  );
  await handleGoogleApiResponse<void>(res, 'Google Calendar');
}

/**
 * Official YouTube Data API v3 read-only channel & recent videos fetch.
 * Requires a valid OAuth 2.0 bearer token granted with `youtube.readonly` scope.
 * Never fabricates channel stats when unauthorized.
 */
export async function fetchAuthorizedYouTubeChannel(): Promise<YouTubeChannelSnapshot> {
  const token = cachedYouTubeAccessToken;
  if (!token) {
    throw new Error(
      'YouTube Data API is not connected. Authorize with an official Google OAuth token carrying youtube.readonly scope first.',
    );
  }

  const chanRes = await fetch(
    'https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,contentDetails&mine=true',
    { headers: { Authorization: `Bearer ${token}` } },
  );
  const chanJson = await handleGoogleApiResponse<{
    items?: Array<{
      id: string;
      snippet?: { title?: string; customUrl?: string };
      statistics?: { subscriberCount?: string; viewCount?: string; videoCount?: string };
      contentDetails?: { relatedPlaylists?: { uploads?: string } };
    }>;
  }>(chanRes, 'YouTube Data API');

  const channel = chanJson.items?.[0];
  if (!channel) {
    throw new Error('No YouTube channel was returned for this authorized Google account.');
  }

  const uploadsPlaylistId = channel.contentDetails?.relatedPlaylists?.uploads;
  const recentVideos: YouTubeChannelSnapshot['recentVideos'] = [];

  if (uploadsPlaylistId) {
    const plRes = await fetch(
      `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,status&maxResults=8&playlistId=${encodeURIComponent(uploadsPlaylistId)}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    const plJson = await handleGoogleApiResponse<{
      items?: Array<{
        snippet?: {
          title?: string;
          description?: string;
          publishedAt?: string;
          resourceId?: { videoId?: string };
        };
        status?: { privacyStatus?: string };
      }>;
    }>(plRes, 'YouTube Data API');

    const videoIds = (plJson.items || [])
      .map((i) => i.snippet?.resourceId?.videoId)
      .filter((id): id is string => Boolean(id));

    const statsMap = new Map<string, { viewCount?: number; likeCount?: number; commentCount?: number }>();
    if (videoIds.length > 0) {
      const vidRes = await fetch(
        `https://www.googleapis.com/youtube/v3/videos?part=statistics,status&id=${encodeURIComponent(videoIds.join(','))}`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      const vidJson = await handleGoogleApiResponse<{
        items?: Array<{
          id: string;
          statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
        }>;
      }>(vidRes, 'YouTube Data API');
      for (const v of vidJson.items || []) {
        statsMap.set(v.id, {
          viewCount: v.statistics?.viewCount ? Number(v.statistics.viewCount) : undefined,
          likeCount: v.statistics?.likeCount ? Number(v.statistics.likeCount) : undefined,
          commentCount: v.statistics?.commentCount ? Number(v.statistics.commentCount) : undefined,
        });
      }
    }

    for (const item of plJson.items || []) {
      const vid = item.snippet?.resourceId?.videoId || '';
      if (!vid) continue;
      const st = statsMap.get(vid);
      recentVideos.push({
        id: vid,
        title: item.snippet?.title || 'Untitled Video',
        description: item.snippet?.description || '',
        publishedAt: item.snippet?.publishedAt || '',
        privacyStatus: item.status?.privacyStatus,
        viewCount: st?.viewCount,
        likeCount: st?.likeCount,
        commentCount: st?.commentCount,
      });
    }
  }

  return {
    channelId: channel.id,
    title: channel.snippet?.title || 'My YouTube Channel',
    customUrl: channel.snippet?.customUrl,
    subscriberCount: channel.statistics?.subscriberCount ? Number(channel.statistics.subscriberCount) : undefined,
    viewCount: channel.statistics?.viewCount ? Number(channel.statistics.viewCount) : undefined,
    videoCount: channel.statistics?.videoCount ? Number(channel.statistics.videoCount) : undefined,
    recentVideos,
    fetchedAt: Date.now(),
  };
}
