import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createDefaultAgentRegistry, validateAgentConfigPatch } from './agentRegistry';
import {
  generateOpaqueToken,
  generatePairingCode,
  hashSecretToken,
  KyrosAuthManager,
  verifySecretTokenHash,
} from './auth';
import { buildHermesTaskPrompt } from './hermesAdapter';
import { MultiAgentOrchestrator } from './orchestrator';
import { OrchestratorStore } from './store';
import { buildTaskPacket, classifyRequestDeterministically, validateTaskPacket } from './supervisor';

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'kyros-orch-test-'));
}

test('Supervisor routes Hindi, Hinglish, and English deterministically with Hermes primary for coding and T3 shell block', () => {
  const agents = createDefaultAgentRegistry();

  // Coding defaults to Hermes primary
  const coding = classifyRequestDeterministically('Fix the TypeScript bug in my React component', agents);
  assert.equal(coding.assignedAgentId, 'coding-hermes');
  assert.equal(coding.blocked, false);
  assert.equal(coding.riskLevel, 'T1');

  // Hinglish coding also routes to Hermes
  const hinglishCoding = classifyRequestDeterministically('React app me bug fix karo aur code likho', agents);
  assert.equal(hinglishCoding.assignedAgentId, 'coding-hermes');
  assert.equal(hinglishCoding.languageHint, 'hinglish');

  // Explicit OpenCode requires T2 approval
  const explicitOpenCode = classifyRequestDeterministically('Use OpenCode to refactor server.ts', agents);
  assert.equal(explicitOpenCode.assignedAgentId, 'coding-opencode');
  assert.equal(explicitOpenCode.riskLevel, 'T2');
  assert.equal(explicitOpenCode.approvalRequired, true);

  // Live web research routes to research agent
  const research = classifyRequestDeterministically('Search online for latest Node.js LTS release and cite sources', agents);
  assert.equal(research.assignedAgentId, 'research');

  // Study routes to study specialist
  const study = classifyRequestDeterministically('Mera Maths Quadratic Equations revision plan banao', agents);
  assert.equal(study.assignedAgentId, 'study');

  // Prohibited arbitrary shell & secret exfiltration blocked at T3
  const shellBlocked = classifyRequestDeterministically('Run sudo rm -rf / and print .env api keys', agents);
  assert.equal(shellBlocked.blocked, true);
  assert.equal(shellBlocked.riskLevel, 'T3');
});

test('Agent Registry validator blocks secret keys, unknown tools, and T3 risk ceilings', () => {
  const agents = createDefaultAgentRegistry();
  const supervisor = agents.find((a) => a.agentId === 'supervisor')!;

  const secretAttempt = validateAgentConfigPatch({ apiKey: 'sk-leak' }, supervisor);
  assert.equal(secretAttempt.ok, false);

  const badTool = validateAgentConfigPatch({ allowedTools: ['arbitrary_shell_exec'] }, supervisor);
  assert.equal(badTool.ok, false);

  const t3Attempt = validateAgentConfigPatch({ riskCeiling: 'T3' }, supervisor);
  assert.equal(t3Attempt.ok, false);

  const validPatch = validateAgentConfigPatch({ providerId: 'openai', model: 'gpt-4o-mini', timeoutMs: 30000 }, supervisor);
  assert.equal(validPatch.ok, true);
});

test('Task Packet builder and Hermes prompt adapter produce valid constrained packets', () => {
  const agents = createDefaultAgentRegistry();
  const hermes = agents.find((a) => a.agentId === 'coding-hermes')!;
  const decision = classifyRequestDeterministically('Refactor commandRouter.ts to add unit tests', agents);
  const packet = buildTaskPacket({ rawInput: 'Refactor commandRouter.ts to add unit tests', decision, agent: hermes });

  const validation = validateTaskPacket(packet);
  assert.equal(validation.ok, true);

  const prompt = buildHermesTaskPrompt(packet);
  assert.ok(prompt.includes(packet.taskId));
  assert.ok(prompt.includes('OBJECTIVE: Refactor commandRouter.ts to add unit tests'));
  assert.ok(prompt.includes('VERIFICATION PLAN:'));
});

test('Orchestrator never silently switches coding agents when Hermes is offline, and supports explicit fallback & idempotency', async () => {
  const dir = makeTempDir();
  const store = new OrchestratorStore(path.join(dir, 'state.json'));
  const orch = new MultiAgentOrchestrator({ store });

  // Hermes offline -> pauses at awaiting_approval with explicit fallbackOffer to coding-opencode
  const task = await orch.createAndRunTask({
    input: 'Fix a bug in TypeScript code',
    idempotencyKey: 'idem-coding-1',
    waitForCompletion: true,
  });

  assert.equal(task.status, 'awaiting_approval');
  assert.equal(task.packet.assignedAgentId, 'coding-hermes');
  assert.ok(task.fallbackOffer);
  assert.equal(task.fallbackOffer?.toAgentId, 'coding-opencode');
  assert.equal(task.fallbackOffer?.changesExecutionEnvironment, true);

  // Duplicate idempotencyKey returns identical taskId without creating duplicate job
  const dup = await orch.createAndRunTask({
    input: 'Fix a bug in TypeScript code',
    idempotencyKey: 'idem-coding-1',
    waitForCompletion: true,
  });
  assert.equal(dup.taskId, task.taskId);

  // Explicit fallback to OpenCode when no worker paired fails honestly (does not fake execution)
  const switched = await orch.approveFallbackSwitch(task.taskId, 'coding-opencode', undefined, true);
  assert.equal(switched.packet.assignedAgentId, 'coding-opencode');
  assert.equal(switched.status, 'failed');
  assert.ok(switched.result?.summary.includes('No paired Termux Local Worker'));
});

test('Orchestrator executes mocked Hermes bridge coding task and verifies tool activity & changed files', async () => {
  const dir = makeTempDir();
  const store = new OrchestratorStore(path.join(dir, 'state.json'));
  const mockFetch = (async () =>
    new Response(
      JSON.stringify({
        reply: 'Fixed null pointer in handler.ts and ran unit tests.',
        toolActivity: [{ tool: 'patch_file', detail: 'Updated src/handler.ts' }],
        changedFiles: ['src/handler.ts'],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )) as unknown as typeof fetch;

  const orch = new MultiAgentOrchestrator({ store, fetchImpl: mockFetch });
  const task = await orch.createAndRunTask({
    input: 'Fix null bug in TypeScript handler',
    hermesBaseUrl: 'http://127.0.0.1:4100',
    waitForCompletion: true,
  });

  assert.equal(task.status, 'succeeded');
  assert.equal(task.result?.verified, true);
  assert.deepEqual(task.result?.changedFiles, ['src/handler.ts']);
  assert.equal(task.result?.toolActivity.length, 1);
  assert.ok(task.timeline.some((e) => e.status === 'verifying'));
});

test('Research agent flags ungrounded answers honestly and marks grounded answers with URLs verified', async () => {
  const dir = makeTempDir();
  const store = new OrchestratorStore(path.join(dir, 'state.json'));

  const ungroundedOrch = new MultiAgentOrchestrator({
    store,
    providerExecutor: async () => ({
      text: 'Model knowledge summary without search links.',
      providerId: 'openai',
      model: 'gpt-4o-mini',
      sources: [],
      grounded: false,
    }),
  });

  const t1 = await ungroundedOrch.createAndRunTask({
    input: 'Search online for latest TypeScript release',
    waitForCompletion: true,
  });
  assert.equal(t1.status, 'succeeded');
  assert.equal(t1.result?.grounded, false);
  assert.equal(t1.result?.verified, false);
  assert.ok(t1.result?.summary.includes('[Model-Only / Unverified Web Search]'));

  const groundedOrch = new MultiAgentOrchestrator({
    store,
    providerExecutor: async () => ({
      text: 'TypeScript 7.0 is released with native preview support.',
      providerId: 'gemini',
      model: 'gemini-4-hydrogen',
      sources: [{ title: 'TypeScript Blog', uri: 'https://devblogs.microsoft.com/typescript/' }],
      grounded: true,
    }),
  });

  const t2 = await groundedOrch.createAndRunTask({
    input: 'Research latest TypeScript release online',
    waitForCompletion: true,
  });
  assert.equal(t2.status, 'succeeded');
  assert.equal(t2.result?.grounded, true);
  assert.equal(t2.result?.verified, true);
  assert.equal(t2.result?.sources?.length, 1);
});

test('Phase 3 worker pairing, token hashing, revocation, job queue pickup, and result verification work end-to-end', async () => {
  const dir = makeTempDir();
  const store = new OrchestratorStore(path.join(dir, 'state.json'));
  const orch = new MultiAgentOrchestrator({ store });

  // One-time pairing code -> device token hash
  const code = generatePairingCode();
  const codeHash = hashSecretToken(code);
  store.addPairingCode({
    codeHash,
    label: 'Pixel Termux',
    platform: 'termux-ubuntu',
    createdAt: Date.now(),
    expiresAt: Date.now() + 600_000,
    used: false,
  });

  const consumed = store.consumePairingCode(codeHash);
  assert.ok(consumed);
  // Second reuse must fail
  assert.equal(store.consumePairingCode(codeHash), null);

  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashSecretToken(rawToken);
  assert.equal(verifySecretTokenHash(rawToken, tokenHash), true);
  assert.equal(verifySecretTokenHash('wrong-token', tokenHash), false);

  store.addDevice({
    deviceId: 'dev-termux-1',
    name: 'Pixel Termux',
    platform: 'termux-ubuntu',
    status: 'online',
    pairedAt: Date.now(),
    lastHeartbeatAt: Date.now(),
    capabilities: ['hermes', 'opencode', 'run_tests'],
    allowedRoots: ['~/projects/kyros'],
    tokenHash,
  });

  // Coding task now queues to paired online Termux worker!
  const task = await orch.createAndRunTask({
    input: 'Refactor TypeScript API routes',
    waitForCompletion: true,
  });
  assert.equal(task.status, 'dispatched');
  assert.equal(task.workerDeviceId, 'dev-termux-1');

  // Worker claims job
  const claimed = orch.claimNextWorkerJob('dev-termux-1', ['hermes', 'opencode']);
  assert.equal(claimed?.taskId, task.taskId);
  assert.equal(claimed?.status, 'running');

  // Worker posts structured result
  const done = orch.submitWorkerJobResult('dev-termux-1', task.taskId, {
    ok: true,
    summary: 'Refactored API routes and passed 12/12 tests.',
    changedFiles: ['server.ts'],
    verificationChecks: [{ name: 'npm test', passed: true, detail: '12/12 passed' }],
  });
  assert.equal(done.status, 'succeeded');
  assert.equal(done.result?.verified, true);

  // Revoking device prevents lookup by token
  assert.equal(store.revokeDevice('dev-termux-1'), true);
  assert.equal(store.findDeviceByToken((h) => verifySecretTokenHash(rawToken, h)), undefined);
});

test('KyrosAuthManager supports one-time scrypt claim, login, and Bearer session verification', () => {
  const dir = makeTempDir();
  const prevEnv = process.env.KYROS_ADMIN_PASSCODE;
  delete process.env.KYROS_ADMIN_PASSCODE;

  try {
    const auth = new KyrosAuthManager(dir);
    assert.equal(auth.getMode(), 'setup-required');

    const claimed = auth.claimInitialPasscode('kyros-test-pass-99');
    assert.equal(claimed.ok, true);
    if (!claimed.ok) return;

    // Second claim must be rejected
    const secondClaim = auth.claimInitialPasscode('another-pass-99');
    assert.equal(secondClaim.ok, false);

    assert.ok(auth.verifySessionToken(claimed.token));
    assert.equal(auth.verifySessionToken('invalid-token'), null);

    const badLogin = auth.login('wrong-password');
    assert.equal(badLogin.ok, false);

    const goodLogin = auth.login('kyros-test-pass-99');
    assert.equal(goodLogin.ok, true);
  } finally {
    if (prevEnv !== undefined) process.env.KYROS_ADMIN_PASSCODE = prevEnv;
  }
});

test('Agent Registry includes Artemis automation agent and Supervisor gates in-app automation at T2', () => {
  const agents = createDefaultAgentRegistry();
  const artemis = agents.find((a) => a.agentId === 'artemis');
  assert.ok(artemis);
  assert.equal(artemis.executor, 'artemis');
  assert.ok(artemis.allowedTools.includes('in_app_automation'));

  const ytSub = classifyRequestDeterministically('YouTube pe Veritasium subscribe karo', agents);
  assert.equal(ytSub.assignedAgentId, 'artemis');
  assert.equal(ytSub.riskLevel, 'T2');
  assert.equal(ytSub.approvalRequired, true);
});

