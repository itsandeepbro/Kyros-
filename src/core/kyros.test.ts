import test from 'node:test';
import assert from 'node:assert/strict';
import { routeCommand } from './commandRouter';
import {
  calculateChapterCompletion,
  calculateOverallSyllabusProgress,
  computeNextRevisionDate,
  getDueRevisions,
  getUpcomingExams,
  buildStudyCoachContext,
} from './studyLogic';
import { createInitialSeedState, serializeBackup, parseBackup } from './persistence';
import {
  matchesKyrosWakeWord,
  extractCompleteSentences,
  StreamingTTSEngine,
} from './speechEngine';
import {
  buildYouTubeSubscribePlaybook,
  buildInstagramFollowPlaybook,
  executeAccessibilityPlaybook,
} from './accessibilityBridge';
import { buildJarvisAppOpenReply } from './jarvisReplies';

test('commandRouter classifies deterministic direct commands without AI', () => {
  const r1 = routeCommand("Show today's tasks", false);
  assert.equal(r1.route, 'DIRECT');
  assert.equal(r1.intent, 'show_tasks');
  assert.equal(r1.riskLevel, 'T0');

  const r2 = routeCommand('Open YouTube.', false);
  assert.equal(r2.route, 'DIRECT');
  assert.equal(r2.intent, 'open_app');
  assert.equal(r2.target, 'youtube');

  const r3 = routeCommand('Check my storage', false);
  assert.equal(r3.route, 'DIRECT');
  assert.equal(r3.intent, 'check_storage');

  const r4 = routeCommand('Start Maths revision', false);
  assert.equal(r4.route, 'DIRECT');
  assert.equal(r4.intent, 'start_study');
});

test('commandRouter routes open-ended prompts to AI and explicit Hermes to HERMES', () => {
  const aiRes = routeCommand('Explain how the quadratic formula is derived', false);
  assert.equal(aiRes.route, 'AI');
  assert.equal(aiRes.intent, 'ai_query');

  const hermesRes = routeCommand('/hermes audit my workspace files', true);
  assert.equal(hermesRes.route, 'HERMES');
  assert.equal(hermesRes.intent, 'hermes_delegate');
  assert.equal(hermesRes.target, 'audit my workspace files');
});

test('commandRouter enforces T2 approval and blocks T3 privileged shell commands', () => {
  const t2 = routeCommand('Clear task history', false);
  assert.equal(t2.route, 'APPROVAL_REQUIRED');
  assert.equal(t2.riskLevel, 'T2');

  const t3 = routeCommand('sudo rm -rf /', false);
  assert.equal(t3.route, 'APPROVAL_REQUIRED');
  assert.equal(t3.riskLevel, 'T3');
  assert.equal(t3.intent, 'blocked_privileged');
});

test('studyLogic calculates C->N->Q->T->R chapter completion and overall progress accurately', () => {
  const seed = createInitialSeedState(new Date('2026-11-25T12:00:00Z'));
  const lifeProcesses = seed.study.chapters.find((c) => c.id === 'ch-sci-life')!;
  assert.equal(calculateChapterCompletion(lifeProcesses), 100);

  const quad = seed.study.chapters.find((c) => c.id === 'ch-math-quad')!;
  // 3/5 stages = 60% * 0.6 = 36; 2/3 topics = 66.67% * 0.4 = 26.67 -> ~63%
  assert.equal(calculateChapterCompletion(quad), 63);

  const overall = calculateOverallSyllabusProgress(seed.study.chapters);
  assert.equal(overall.totalChapters, seed.study.chapters.length);
  assert.ok(overall.percentage > 0 && overall.percentage < 100);
});

test('studyLogic schedules spaced revisions and adapts to low confidence', () => {
  const nextStrong = computeNextRevisionDate('2026-11-25', 2, 4, [1, 3, 7, 14, 30]);
  assert.equal(nextStrong, '2026-12-02'); // +7 days

  const nextWeak = computeNextRevisionDate('2026-11-25', 2, 2, [1, 3, 7, 14, 30]);
  assert.equal(nextWeak, '2026-11-28'); // shortened to +3 days
});

test('studyLogic filters due revisions, upcoming exams, and respects AI Coach permission', () => {
  const seed = createInitialSeedState(new Date('2026-11-25T12:00:00Z'));
  const due = getDueRevisions(seed.study.chapters, '2026-11-25');
  assert.ok(due.length >= 2);

  const exams = getUpcomingExams(seed.study.exams, '2026-11-25');
  assert.equal(exams.length, 2);
  assert.ok(exams[0].daysRemaining < exams[1].daysRemaining);

  const ctxAllowed = buildStudyCoachContext(seed.study, '2026-11-25');
  assert.ok(ctxAllowed.includes('Quadratic Equations'));

  const deniedStudy = {
    ...seed.study,
    profile: { ...seed.study.profile, aiCoachPermission: false },
  };
  const ctxDenied = buildStudyCoachContext(deniedStudy, '2026-11-25');
  assert.ok(ctxDenied.includes('disabled by user permission'));
});

test('persistence backup serialization and restoration preserves study state', () => {
  const seed = createInitialSeedState(new Date('2026-11-25T12:00:00Z'));
  const json = serializeBackup(seed);
  const restored = parseBackup(json);
  assert.equal(restored.study.subjects.length, seed.study.subjects.length);
  assert.equal(restored.study.tasks.length, seed.study.tasks.length);
  assert.equal(restored.files.length, seed.files.length);
  assert.equal(restored.settings.providers.geminiModel, 'gemini-3.5-flash-lite');
});

test('commandRouter supports /model switching, optimistic local actions, and T2 in-app automation intents', () => {
  const m1 = routeCommand('/model gemini-3.8-flash', false);
  assert.equal(m1.route, 'MODEL_SWITCH');
  assert.equal(m1.intent, 'switch_model');
  assert.equal(m1.target, 'gemini-3.8-flash');

  const m2 = routeCommand('/model hydrogen', false);
  assert.equal(m2.route, 'MODEL_SWITCH');
  assert.equal(m2.target, 'gemini-4-hydrogen');

  const bat = routeCommand('check battery', false);
  assert.equal(bat.route, 'DIRECT');
  assert.equal(bat.intent, 'check_battery');

  const timer = routeCommand('set timer 10 minutes', false);
  assert.equal(timer.route, 'DIRECT');
  assert.equal(timer.intent, 'set_timer');
  assert.equal(timer.payload?.seconds, 600);

  const shot = routeCommand('take screenshot', false);
  assert.equal(shot.route, 'DIRECT');
  assert.equal(shot.intent, 'take_screenshot');

  const yt = routeCommand('YouTube pe Veritasium subscribe karo', false);
  assert.equal(yt.route, 'ARTEMIS');
  assert.equal(yt.riskLevel, 'T2');
  assert.equal(yt.intent, 'in_app_action');
  assert.equal(yt.target, 'Veritasium');

  const ig = routeCommand('Instagram pe nasa follow karo', false);
  assert.equal(ig.route, 'ARTEMIS');
  assert.equal(ig.riskLevel, 'T2');
  assert.equal(ig.target, 'nasa');
});

test('speechEngine matches all Kyros wake-word variants and splits streaming sentences cleanly', () => {
  for (const variant of ['Kyros', 'Kairos', 'Kairo', 'Chaos', 'Cyrus']) {
    const res = matchesKyrosWakeWord(`Hey ${variant}, check battery`);
    assert.equal(res.matched, true);
    assert.equal(res.command, 'check battery');
  }

  const nonMatch = matchesKyrosWakeWord('Open study manager');
  assert.equal(nonMatch.matched, false);

  const split = extractCompleteSentences('Quantum tunneling is fascinating. It lets particles pass barriers! Next');
  assert.equal(split.sentences.length, 2);
  assert.equal(split.remainder.trim(), 'Next');
});

test('accessibilityBridge builds bounded playbooks and falls back cleanly in web runtime', async () => {
  const ytPlaybook = buildYouTubeSubscribePlaybook('Veritasium');
  assert.equal(ytPlaybook.steps.length, 5);
  assert.ok(ytPlaybook.fallbackUrl.includes('Veritasium'));

  const igPlaybook = buildInstagramFollowPlaybook('@nasa');
  assert.equal(igPlaybook.steps.length, 5);
  assert.equal(igPlaybook.fallbackUrl, 'https://www.instagram.com/nasa/');

  const webRes = await executeAccessibilityPlaybook(ytPlaybook);
  assert.equal(webRes.mode, 'web-fallback');
  assert.equal(webRes.ok, true);
  assert.ok(webRes.fallbackUrl?.includes('Veritasium'));
});

test('StreamingTTSEngine fires onSpeakingChange(false) on completion and recovers when TTS stalls', async () => {
  const prevWindow = (globalThis as Record<string, unknown>).window;
  const prevUtter = (globalThis as Record<string, unknown>).SpeechSynthesisUtterance;

  class MockUtterance {
    text: string;
    lang = 'en-IN';
    rate = 1;
    onstart: (() => void) | null = null;
    onend: (() => void) | null = null;
    onerror: (() => void) | null = null;
    constructor(text: string) {
      this.text = text;
    }
  }

  let lastUtter: MockUtterance | null = null;
  let cancelCount = 0;

  (globalThis as Record<string, unknown>).SpeechSynthesisUtterance = MockUtterance;
  (globalThis as Record<string, unknown>).window = {
    speechSynthesis: {
      speak: (u: MockUtterance) => {
        lastUtter = u;
      },
      cancel: () => {
        cancelCount += 1;
      },
    },
  };

  try {
    const events: boolean[] = [];
    const tts = new StreamingTTSEngine({
      language: 'en-IN',
      rate: 1.05,
      startTimeoutMs: 40,
      onSpeakingChange: (s) => events.push(s),
    });

    // Case 1: Normal onstart + onend notifies false cleanly
    tts.speakNow('Model switched successfully.');
    assert.equal(tts.isSpeaking(), true);
    assert.deepEqual(events, [true]);
    lastUtter!.onstart?.();
    lastUtter!.onend?.();
    assert.equal(tts.isSpeaking(), false);
    assert.deepEqual(events, [true, false]);

    // Case 2: Silent/headless browser never fires onstart or onend -> watchdog recovers
    tts.speakNow('This utterance stalls in headless Chrome.');
    assert.equal(tts.isSpeaking(), true);
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(tts.isSpeaking(), false);
    assert.ok(cancelCount >= 1);
    assert.deepEqual(events, [true, false, true, false]);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as Record<string, unknown>).window;
    } else {
      (globalThis as Record<string, unknown>).window = prevWindow;
    }
    if (prevUtter === undefined) {
      delete (globalThis as Record<string, unknown>).SpeechSynthesisUtterance;
    } else {
      (globalThis as Record<string, unknown>).SpeechSynthesisUtterance = prevUtter;
    }
  }
});

test('commandRouter opens yt, Hinglish apps, arbitrary safe websites, and YouTube/Google searches', () => {
  const yt = routeCommand('open yt', false);
  assert.equal(yt.route, 'DIRECT');
  assert.equal(yt.intent, 'open_app');
  assert.equal(yt.target, 'youtube');
  assert.equal(yt.payload?.url, 'https://www.youtube.com');

  const hinglish = routeCommand('youtube kholo', false);
  assert.equal(hinglish.route, 'DIRECT');
  assert.equal(hinglish.intent, 'open_app');
  assert.equal(hinglish.target, 'youtube');

  const polite = routeCommand('Hey Kyros please open spotify', false);
  assert.equal(polite.route, 'DIRECT');
  assert.equal(polite.intent, 'open_app');
  assert.equal(polite.target, 'spotify');

  const customDomain = routeCommand('open openai.com', false);
  assert.equal(customDomain.route, 'DIRECT');
  assert.equal(customDomain.intent, 'open_app');
  assert.equal(customDomain.payload?.url, 'https://openai.com/');

  const unsafeScheme = routeCommand('open javascript:alert(1)', false);
  assert.notEqual(unsafeScheme.intent, 'open_app');

  const ytSearch = routeCommand('play quadratic equations on yt', false);
  assert.equal(ytSearch.route, 'DIRECT');
  assert.equal(ytSearch.intent, 'open_app');
  assert.ok(String(ytSearch.payload?.url).includes('youtube.com/results?search_query=quadratic'));
});

test('buildJarvisAppOpenReply crafts JARVIS-style YouTube reply referencing real study progress', () => {
  const seed = createInitialSeedState(new Date('2026-11-25T12:00:00Z'));
  const reply = buildJarvisAppOpenReply({
    appName: 'YouTube',
    appId: 'youtube',
    url: 'https://www.youtube.com',
    openedNative: false,
    study: seed.study,
  });

  assert.match(reply.spokenText, /Certainly, Sir/i);
  assert.match(reply.spokenText, /opening YouTube/i);
  assert.match(reply.spokenText, /Quadratic Equations/i);
  assert.ok(reply.chatMarkdown.includes('https://www.youtube.com'));
  assert.ok(reply.chatMarkdown.includes('youtube.com/results?search_query='));
});



