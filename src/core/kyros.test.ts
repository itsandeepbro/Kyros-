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
});
