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
      provider: 'device',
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
    await new Promise((r) => setTimeout(r, 10));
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

test('buildJarvisAppOpenReply crafts JARVIS-style YouTube reply referencing real study progress and varies openings', () => {
  const seed = createInitialSeedState(new Date('2026-11-25T12:00:00Z'));
  const reply1 = buildJarvisAppOpenReply({
    appName: 'YouTube',
    appId: 'youtube',
    url: 'https://www.youtube.com',
    openedNative: false,
    study: seed.study,
  });
  const reply2 = buildJarvisAppOpenReply({
    appName: 'YouTube',
    appId: 'youtube',
    url: 'https://www.youtube.com',
    openedNative: false,
    study: seed.study,
  });

  assert.match(reply1.spokenText, /^(Certainly|Right away|On it|Understood|Very well), Sir\./i);
  assert.match(reply1.spokenText, /opening YouTube/i);
  assert.match(reply1.spokenText, /Quadratic Equations/i);
  assert.notEqual(reply1.spokenText.split('.')[0], reply2.spokenText.split('.')[0]);
  assert.ok(reply1.chatMarkdown.includes('https://www.youtube.com'));
  assert.ok(reply1.chatMarkdown.includes('youtube.com/results?search_query='));
});

test('in-app Needle 3 offline router handles torch, battery, and searches with zero localhost calls', async () => {
  const { routeCommandWithNeedle3 } = await import('./commandRouter');

  const torchOn = await routeCommandWithNeedle3('turn on torch', { hermesConnected: false });
  assert.equal(torchOn.route, 'DIRECT');
  assert.equal(torchOn.intent, 'toggle_torch');
  assert.equal(torchOn.payload?.enabled, true);

  const torchOff = await routeCommandWithNeedle3('flashlight band karo', { hermesConnected: false });
  assert.equal(torchOff.route, 'DIRECT');
  assert.equal(torchOff.intent, 'toggle_torch');
  assert.equal(torchOff.payload?.enabled, false);

  const batFuzzy = await routeCommandWithNeedle3('how much battery left', { hermesConnected: false });
  assert.equal(batFuzzy.route, 'DIRECT');
  assert.equal(batFuzzy.intent, 'check_battery');
  assert.equal(batFuzzy.routedBy, 'needle3-in-app');

  const ytFuzzy = await routeCommandWithNeedle3('yt Quadratic Equations lecture', { hermesConnected: false });
  assert.equal(ytFuzzy.route, 'DIRECT');
  assert.equal(ytFuzzy.intent, 'open_app');
  assert.equal(ytFuzzy.target, 'youtube');
  assert.match(String(ytFuzzy.payload?.url), /quadratic/i);
});

test('Maya-style autonomous micro-task engine splits compound commands and rejects unsafe shell steps', async () => {
  const { buildOfflineMicroTaskPlan, sanitizeCloudMicroSteps } = await import('./microTaskEngine');

  const compound = routeCommand('open yt and set timer 5 minutes', false);
  assert.equal(compound.route, 'DIRECT');
  assert.equal(compound.intent, 'micro_task_plan');

  const plan = buildOfflineMicroTaskPlan('open yt and set timer 5 minutes');
  assert.ok(plan);
  assert.equal(plan!.plannerSource, 'needle3-offline');
  assert.equal(plan!.steps.length, 2);
  assert.equal(plan!.steps[0].action, 'open_app');
  assert.equal(plan!.steps[1].action, 'set_timer');
  assert.equal(plan!.steps[1].args.seconds, 300);

  const torchAndBattery = buildOfflineMicroTaskPlan('turn on torch and check battery');
  assert.ok(torchAndBattery);
  assert.equal(torchAndBattery!.steps.length, 2);
  assert.equal(torchAndBattery!.steps[0].action, 'toggle_torch');
  assert.equal(torchAndBattery!.steps[1].action, 'check_battery');

  const sanitized = sanitizeCloudMicroSteps([
    { action: 'exec_shell', label: 'bad', args: { cmd: 'rm -rf /' } },
    { action: 'open_app', label: 'Open YouTube', args: { app: 'youtube' } },
    { action: 'set_timer', label: '20m timer', args: { seconds: 1200 } },
  ]);
  assert.equal(sanitized.length, 2);
  assert.equal(sanitized[0].action, 'open_app');
  assert.equal(sanitized[1].action, 'set_timer');
});

test('apiKeysStore exports/imports JSON vault and resolves provider-specific keys', async () => {
  const { exportApiKeysJson, parseApiKeysJson, resolveApiKeyForRequest } = await import('./apiKeysStore');

  const vault = {
    gemini: 'AIza-demo-gemini',
    openrouter: 'sk-or-demo-router',
    nvidia: 'nvapi-demo-nim',
    groq: 'gsk-demo-groq',
  };

  const json = exportApiKeysJson(vault);
  const restored = parseApiKeysJson(json);
  assert.deepEqual(restored, vault);

  assert.equal(resolveApiKeyForRequest('gemini', undefined, vault).key, 'AIza-demo-gemini');
  assert.equal(resolveApiKeyForRequest('openai', 'https://openrouter.ai/api/v1', vault).source, 'openrouter');
  assert.equal(resolveApiKeyForRequest('openai', 'https://integrate.api.nvidia.com/v1', vault).source, 'nvidia');
  assert.equal(resolveApiKeyForRequest('openai', 'https://api.groq.com/openai/v1', vault).source, 'groq');
});

test('persistence strips legacy localhost defaults and enables safe auto-run by default', async () => {
  const { migrateState } = await import('./persistence');
  const legacy = {
    settings: {
      needle3: { baseUrl: 'http://127.0.0.1:8081', enabled: true },
      artemis: { baseUrl: 'http://127.0.0.1:8788', token: '', enabled: true },
    },
  };
  const migrated = migrateState(legacy);
  assert.equal(migrated.settings.needle3.baseUrl, '');
  assert.equal(migrated.settings.needle3.mode, 'in-app');
  assert.equal(migrated.settings.artemis.baseUrl, '');
  assert.equal(migrated.settings.artemis.mode, 'in-app');
  assert.equal(migrated.settings.artemis.autoApproveSafeActions, true);
  assert.equal(migrated.settings.voice.ttsProvider, 'elevenlabs');
});

test('contextManager resolves follow-ups, selects relevant memories, and compacts long conversations', async () => {
  const {
    createEmptyActiveContext,
    resolveFollowUpInput,
    selectRelevantMemories,
    compactConversationMessages,
  } = await import('./contextManager');

  const ctx = createEmptyActiveContext();
  ctx.lastOpenedApp = { id: 'youtube', name: 'YouTube', url: 'https://www.youtube.com' };
  ctx.lastTopic = 'Quadratic Equations';

  const reopen = resolveFollowUpInput('open that app again', ctx, []);
  assert.equal(reopen.resolvedText, 'open youtube');
  assert.ok(reopen.usedContextHint?.includes('YouTube'));

  const cont = resolveFollowUpInput('continue', ctx, [
    { id: 'm1', role: 'assistant', content: 'Previous explanation here', timestamp: 1000 },
  ]);
  assert.match(cont.resolvedText, /Quadratic Equations/);

  const memories = Array.from({ length: 10 }, (_, idx) => ({
    id: `mem-${idx}`,
    category: idx === 7 ? ('Project context' as const) : ('Saved fact' as const),
    title: idx === 7 ? 'YouTube editing workflow' : `Note ${idx}`,
    content: idx === 7 ? 'Prefer concise 8-minute tutorials with crisp hooks' : `Unrelated entry ${idx}`,
    createdAt: 1000 + idx,
    updatedAt: 1000 + idx,
  }));
  const relevant = selectRelevantMemories('youtube editing hook', memories, 4);
  assert.equal(relevant.length, 4);
  assert.equal(relevant[0].id, 'mem-7');

  const longThread = Array.from({ length: 18 }, (_, i) => ({
    id: `msg-${i}`,
    role: (i % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
    content: `Turn content number ${i}`,
    timestamp: 1000 + i,
  }));
  const compacted = compactConversationMessages(longThread, 12);
  assert.equal(compacted.recentMessages.length, 12);
  assert.ok(compacted.olderSummary.includes('earlier messages summarized'));
});

test('StreamingTTSEngine plays consecutive cloud TTS turns sequentially, aborts cleanly, and surfaces errors', async () => {
  const prevWindow = (globalThis as Record<string, unknown>).window;
  const prevAudio = (globalThis as Record<string, unknown>).Audio;
  const prevUrl = (globalThis as Record<string, unknown>).URL;
  const createdUrls: string[] = [];
  const revokedUrls: string[] = [];
  let playCount = 0;

  class MockAudio {
    src = '';
    onended: (() => void) | null = null;
    onerror: (() => void) | null = null;
    pause() {}
    async play() {
      playCount += 1;
      setTimeout(() => {
        this.onended?.();
      }, 10);
    }
  }

  (globalThis as Record<string, unknown>).window = {};
  (globalThis as Record<string, unknown>).Audio = MockAudio;
  (globalThis as Record<string, unknown>).URL = {
    createObjectURL: () => {
      const url = `blob:mock-${createdUrls.length + 1}`;
      createdUrls.push(url);
      return url;
    },
    revokeObjectURL: (u: string) => {
      revokedUrls.push(u);
    },
  };

  try {
    const speakingStates: boolean[] = [];
    const statuses: string[] = [];
    let fetchCalls = 0;

    const tts = new StreamingTTSEngine({
      language: 'en-IN',
      rate: 1.0,
      provider: 'elevenlabs',
      fallbackToDevice: false,
      fetchImpl: (async () => {
        fetchCalls += 1;
        return new Response(new Blob(['fake-mp3'], { type: 'audio/mpeg' }), {
          status: 200,
          headers: { 'Content-Type': 'audio/mpeg', 'X-Kyros-TTS-Provider': 'elevenlabs' },
        });
      }) as typeof fetch,
      onSpeakingChange: (s) => speakingStates.push(s),
      onStatusChange: (st) => statuses.push(st.state),
    });

    tts.speakNow('First turn spoken aloud.');
    await new Promise((r) => setTimeout(r, 45));
    tts.speakNow('Second turn spoken aloud.');
    await new Promise((r) => setTimeout(r, 45));

    assert.equal(fetchCalls, 2);
    assert.equal(playCount, 2);
    assert.equal(tts.isSpeaking(), false);
    assert.equal(revokedUrls.length, 2);
    assert.ok(speakingStates.includes(true));
    assert.equal(speakingStates[speakingStates.length - 1], false);

    // HTTP 429 surfaces honest error status without throwing
    const errorTts = new StreamingTTSEngine({
      language: 'en-IN',
      rate: 1.0,
      provider: 'elevenlabs',
      fallbackToDevice: false,
      fetchImpl: (async () =>
        new Response(JSON.stringify({ error: 'Quota exceeded' }), {
          status: 429,
          headers: { 'Content-Type': 'application/json' },
        })) as typeof fetch,
    });
    errorTts.speakNow('Should fail cleanly');
    await new Promise((r) => setTimeout(r, 35));
    assert.equal(errorTts.isSpeaking(), false);
    assert.equal(errorTts.getLastStatus()?.state, 'error');
    assert.match(errorTts.getLastStatus()?.message || '', /Quota exceeded/i);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as Record<string, unknown>).window;
    } else {
      (globalThis as Record<string, unknown>).window = prevWindow;
    }
    if (prevAudio === undefined) {
      delete (globalThis as Record<string, unknown>).Audio;
    } else {
      (globalThis as Record<string, unknown>).Audio = prevAudio;
    }
    if (prevUrl === undefined) {
      delete (globalThis as Record<string, unknown>).URL;
    } else {
      (globalThis as Record<string, unknown>).URL = prevUrl;
    }
  }
});

test('Creator Intelligence generates deduped ideas, SEO package, weekly calendar, and 9-step MAYA mission with approval gate', async () => {
  const {
    createDefaultCreatorProfile,
    generateVideoIdeas,
    generateYouTubeSeoPackage,
    generateWeeklyContentCalendar,
    createCreatorProductionMission,
    runCreatorMissionSteps,
    pauseCreatorMission,
    cancelCreatorMission,
    approveCreatorMissionFinalGate,
  } = await import('./creatorIntelligence');

  const profile = createDefaultCreatorProfile();
  const ideasRes = await generateVideoIdeas({ profile, recentIdeas: [], count: 4, format: 'mixed' });
  assert.equal(ideasRes.ideas.length, 4);
  const titleSet = new Set(ideasRes.ideas.map((i) => i.title.toLowerCase()));
  assert.equal(titleSet.size, 4);

  const seo = await generateYouTubeSeoPackage({
    topic: 'Complete Capacitor APK Workflow',
    format: 'long',
    profile,
  });
  assert.ok(seo.recommendedTitle.length > 5);
  assert.ok(seo.hashtags.length >= 2);
  assert.ok(seo.outline.length >= 3);

  const cal = generateWeeklyContentCalendar(profile, [], '2026-11-30');
  assert.ok(cal.length >= 3);

  const mission = createCreatorProductionMission({
    goal: 'Build & publish Capacitor tutorial',
    topic: 'Capacitor Android Build',
    format: 'long',
  });
  assert.equal(mission.steps.length, 9);

  // Running through step 9 pauses on waiting_approval for publish gate
  const bundle = await runCreatorMissionSteps({
    mission,
    profile,
  });
  assert.equal(bundle.mission.status, 'waiting_approval');
  assert.equal(bundle.mission.steps[8].status, 'waiting_approval');

  const approved = approveCreatorMissionFinalGate(bundle.mission);
  assert.equal(approved.status, 'completed');
  assert.equal(approved.steps[8].status, 'completed');

  const paused = pauseCreatorMission(mission);
  assert.equal(paused.status, 'paused');
  const cancelled = cancelCreatorMission(paused);
  assert.equal(cancelled.status, 'cancelled');
});

test('Daily Life Agents parse Hinglish tasks, detect calendar conflicts, evaluate recurring reminders, and build honest briefings', async () => {
  const {
    parseNaturalDailyTask,
    detectCalendarConflicts,
    suggestAvailableSlots,
    createReminderDeduplicated,
    evaluateDueReminders,
    buildDailyBriefing,
    createInitialCreatorLifeState,
  } = await import('./dailyLifeAgents');

  const task = parseNaturalDailyTask('create a daily task to record intro video tomorrow at 5 PM', '2026-11-28');
  assert.equal(task.title, 'Record intro video');
  assert.equal(task.dueDate, '2026-11-29');
  assert.equal(task.dueTime, '17:00');
  assert.equal(task.category, 'YouTube / Creator');

  const existing = [
    {
      id: 'ev-1',
      title: 'Physics Revision',
      date: '2026-11-28',
      startTime: '17:00',
      endTime: '18:00',
      source: 'local' as const,
      dedupeKey: 'local:physics revision::2026-11-28::17:00',
      createdAt: 1,
      updatedAt: 1,
    },
  ];
  const conflicts = detectCalendarConflicts(existing, {
    date: '2026-11-28',
    startTime: '17:30',
    endTime: '18:30',
  });
  assert.equal(conflicts.length, 1);

  const freeSlots = suggestAvailableSlots(existing, '2026-11-28', 60);
  assert.ok(freeSlots.length > 0);
  assert.ok(!freeSlots.some((s) => s.startTime === '17:00'));

  const remRes = createReminderDeduplicated([], {
    title: 'Upload YouTube Short',
    triggerDate: '2026-11-28',
    triggerTime: '09:00',
    kind: 'creator',
    recurrence: 'daily',
  });
  assert.equal(remRes.created !== null, true);

  const dueEval = evaluateDueReminders(remRes.reminders, new Date('2026-11-28T09:15:00'));
  assert.equal(dueEval.due.length, 1);
  assert.equal(dueEval.updated[0].triggerDate, '2026-11-29');

  const seed = createInitialSeedState(new Date('2026-11-28T09:00:00Z'));
  const life = createInitialCreatorLifeState('2026-11-28');
  const briefing = buildDailyBriefing({
    study: seed.study,
    life,
    todayIso: '2026-11-28',
    weatherSummary: null,
  });
  assert.ok(briefing.sections.length >= 4);
  assert.equal(
    briefing.sections.some((s) => s.title.toLowerCase().includes('weather')),
    false,
  );

  const cmdTask = routeCommand('create a daily task to record intro video tomorrow at 5 PM', false);
  assert.equal(cmdTask.route, 'DIRECT');
  assert.equal(cmdTask.intent, 'daily_task_add');

  const cmdBrief = routeCommand("give me today's briefing", false);
  assert.equal(cmdBrief.route, 'DIRECT');
  assert.equal(cmdBrief.intent, 'morning_briefing');
});

test('whisperEngine resamples PCM, encodes valid 16kHz mono WAV, cleans hallucinations, and falls back to server STT', async () => {
  const {
    WHISPER_BASE_MODEL_ID,
    WhisperBaseClient,
    cleanWhisperTranscript,
    encodeWav16kMono,
    mapVoiceLanguageToWhisper,
    mergeFloat32Chunks,
    resampleTo16kMono,
  } = await import('./whisperEngine');

  assert.equal(mapVoiceLanguageToWhisper('hi-IN'), 'hindi');
  assert.equal(mapVoiceLanguageToWhisper('en-US'), 'english');
  assert.equal(mapVoiceLanguageToWhisper('en-IN'), undefined);

  // Merge & resample 48kHz -> 16kHz (factor of 3)
  const merged = mergeFloat32Chunks([new Float32Array(2400).fill(0.25), new Float32Array(2400).fill(-0.25)]);
  assert.equal(merged.length, 4800);
  const resampled = resampleTo16kMono(merged, 48000, 16000);
  assert.equal(resampled.length, 1600);

  // Encode WAV header & PCM bytes (44 header + 1600*2 bytes)
  const wav = encodeWav16kMono(resampled, 16000);
  assert.equal(wav.length, 44 + 1600 * 2);
  assert.equal(String.fromCharCode(wav[0], wav[1], wav[2], wav[3]), 'RIFF');
  assert.equal(String.fromCharCode(wav[8], wav[9], wav[10], wav[11]), 'WAVE');

  // Hallucination cleaner
  assert.equal(cleanWhisperTranscript('[BLANK_AUDIO]'), '');
  assert.equal(cleanWhisperTranscript('(Music)'), '');
  assert.equal(cleanWhisperTranscript('  [Music]  open   youtube  '), 'open youtube');

  // Seed default uses whisper-base
  const seed = createInitialSeedState(new Date('2026-11-28T09:00:00Z'));
  assert.equal(seed.settings.voice.sttProvider, 'whisper-base');
  assert.equal(seed.settings.voice.whisperModelId, WHISPER_BASE_MODEL_ID);

  // WhisperBaseClient falls back cleanly to /api/stt/transcribe when Worker is unavailable
  const capturedBody: { wavBase64?: string; modelId?: string } = {};
  const client = new WhisperBaseClient({
    fetchImpl: (async (_url, init) => {
      Object.assign(
        capturedBody,
        JSON.parse(String(init?.body || '{}')) as { wavBase64?: string; modelId?: string },
      );
      return new Response(
        JSON.stringify({
          text: 'Open YouTube [Music]',
          model: WHISPER_BASE_MODEL_ID,
          backend: 'server',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch,
  });

  const result = await client.transcribe(resampled, { language: 'en-IN' });
  assert.equal(result.text, 'Open YouTube');
  assert.equal(result.backend, 'server');
  assert.equal(result.modelId, WHISPER_BASE_MODEL_ID);
  assert.ok(capturedBody.wavBase64 && capturedBody.wavBase64.length > 40);
  client.dispose();
});
