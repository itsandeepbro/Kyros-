# KYROS Voice + Multi-Agent Upgrade Plan

## Target deployment

- KYROS web app and orchestrator: cloud-hosted Node/Express + React.
- Hermes: existing installation inside Termux/Ubuntu on the Android phone; remains an external agent and is the default coding executor.
- OpenCode: installed in Termux/Ubuntu and invoked by a local worker only when explicitly selected or when Hermes is unavailable/unsuitable.
- Voice: Android companion/foreground service for wake-word detection; cloud web UI remains the control panel and conversation surface.

## What the current ZIP already contains

- Express backend in `server.ts`.
- Provider support for Gemini, Ollama and OpenAI-compatible endpoints.
- `/api/ai/chat`, `/api/ai/test`, `/api/providers/status`.
- Hermes bridge endpoints `/api/hermes/discover` and `/api/hermes/delegate`.
- `commandRouter.ts` with deterministic command routing and T0-T3 risk levels.
- Browser voice overlay in `src/components/VoiceOverlay.tsx` using Web Speech API, `continuous = false`; this is push-to-talk/session capture, not always-on wake word.
- `App.tsx` currently sends Hermes-prefixed commands to Hermes, but there is no general multi-agent orchestrator, model-per-agent registry, or agent-to-agent task handoff.

## Critical network design

A cloud server cannot reach `127.0.0.1` inside Termux. Do not put a public tunnel URL to an unauthenticated shell endpoint.

Preferred design: Termux runs a small KYROS Local Worker that makes an outbound authenticated HTTPS/WebSocket connection to the cloud. The cloud queues signed jobs; the worker polls or maintains an outbound WebSocket, executes only registered actions, and posts structured results. No inbound phone port is required.

Worker pairing:
1. User creates a one-time pairing code in KYROS Settings.
2. Termux worker exchanges it for a device-scoped token.
3. Store token in Termux private app storage with restrictive permissions; never send it to the browser.
4. Cloud can revoke the device token at any time.
5. Every job has an ID, expiry, allowed capability, requested approval level and audit record.

## Architecture

### A. KYROS Supervisor (fast model)
Responsibilities:
- Understand Hindi, Hinglish and English requests.
- Classify intent and estimate complexity/risk.
- Produce a structured Task Packet, not a vague free-form prompt.
- Select agent, provider and model from saved routing policy.
- Track progress, handle retries/timeouts/cancellation, and summarize results.
- Ask for clarification when the task is ambiguous.
- Never claim an action succeeded until an agent returns a verifiable result.

### B. Agent registry and model routing
Each agent configuration should contain:
- `agentId`, display name, enabled flag, description and capabilities.
- `executor`: `provider`, `hermes`, `opencode-worker`, or `local-tool`.
- `providerId`, `model`, optional base URL reference (never API key in browser state).
- timeout, max retries, priority, fallback agent and concurrency limit.
- allowed tools, risk ceiling and approval policy.

Suggested defaults (all editable):
- Supervisor: fast Gemini model, low latency, concise output.
- Coding: Hermes on Termux (primary).
- Coding fallback: OpenCode on Termux worker (manual/explicit fallback initially).
- Research: web-search provider/tool adapter + a capable reasoning model.
- Study: fast model with read-only access to Study Manager context.
- Reasoning: stronger configured Gemini/OpenAI model.
- Verification: separate model or deterministic test runner; never simply trust the coding agent's self-report.

Do not hardcode model names as guaranteed availability. Fetch provider/model availability where supported and let the user configure exact IDs.

### C. Structured task packet
Use a typed object similar to:

```ts
interface AgentTaskPacket {
  taskId: string;
  parentTaskId?: string;
  createdAt: number;
  expiresAt: number;
  objective: string;
  context: string;
  constraints: string[];
  requestedOutputs: string[];
  assignedAgentId: string;
  providerId?: string;
  model?: string;
  toolAllowlist: string[];
  riskLevel: 'T0' | 'T1' | 'T2' | 'T3';
  approvalRequired: boolean;
  verificationPlan: string[];
}
```

Task results should include `taskId`, status, concise summary, artifacts/changed files, tool activity, verification results, errors, duration and follow-up suggestions.

### D. Agent orchestration lifecycle

`queued -> planning -> awaiting_approval (if required) -> dispatched -> running -> verifying -> succeeded | failed | cancelled | timed_out`

Persist each transition. Support cancellation and idempotency. Limit parallel jobs. A task must not silently switch to another executor if the original agent is unavailable; show the fallback choice and request approval when it changes the execution environment.

### E. Hermes and OpenCode execution

- Keep existing `/api/hermes/discover` and `/api/hermes/delegate` as compatibility adapters.
- Add a cloud-to-Termux worker queue for jobs that must execute on the phone.
- The Termux worker exposes capabilities to the cloud, not an arbitrary shell.
- Coding tasks default to Hermes. OpenCode is an additional executor, not a replacement.
- Start with explicit project-root allowlisting. Worker rejects paths outside registered workspace roots.
- Commands are selected from a capability catalog; do not accept arbitrary shell strings from model output.
- Require approval before file deletion, package installation, network downloads, git push, secrets access, or commands outside the workspace.
- Never expose `.env`, API keys, SSH keys, browser cookies or Termux private data to agents by default.

### F. Voice and wake-word design

The existing browser SpeechRecognition overlay is not an always-on wake-word engine. A cloud webpage cannot reliably keep the microphone active while backgrounded or the phone is locked.

Implement two layers:
1. Keep browser push-to-talk as the reliable fallback.
2. Add an Android companion/foreground service for wake-word detection. The Android service locally detects the wake phrase, then starts a short capture session and sends the transcript/audio securely to KYROS cloud. Use a documented wake-word SDK/engine with explicit microphone permission, visible foreground-service notification, pause/disable control and battery-conscious behavior.

Do not implement hidden microphone capture. Do not claim wake-word works when the companion service is not installed/running. Show states: Disabled, Permission needed, Armed, Listening, Processing, Speaking, Error.

Conversation loop:
`wake phrase -> short capture -> speech-to-text -> supervisor -> task routing -> result -> text-to-speech -> return to Armed`

Include interruption/stop, timeout, no-speech handling, Hindi (`hi-IN`) and English India (`en-IN`), and typed fallback. TTS must be cancellable. Add a clear privacy indicator and one-tap mic disable.

### G. UI changes

Add an Agents area with:
- Agent cards and online/offline/busy state.
- Provider/model assignment per agent.
- Task queue and live task timeline.
- Current executor and task result.
- Approval inbox.
- Worker device status and last heartbeat.

Add Voice settings:
- Wake word on/off (off by default until Android companion is paired).
- Microphone permission/companion status.
- Language, TTS voice/rate, sensitivity and quiet hours.
- Push-to-talk fallback.

Add Integrations settings:
- Hermes connection and capabilities.
- Termux Worker pairing/revocation.
- OpenCode capability status.
- Provider credentials stored only as cloud secrets/server-side environment variables.

## API additions (suggested)

- `GET /api/agents` — safe public agent configuration/status (no secrets).
- `PUT /api/agents/:id/config` — update allowed routing settings after auth.
- `POST /api/agent-tasks` — create task packet.
- `GET /api/agent-tasks/:id` — status/result.
- `POST /api/agent-tasks/:id/cancel` — cancellation.
- `GET /api/agent-tasks` — recent task list.
- `POST /api/devices/pair/start` — issue one-time pairing code.
- `POST /api/devices/pair/complete` — exchange code for device token.
- `POST /api/worker/heartbeat` — worker status/capabilities (authenticated).
- `GET /api/worker/jobs/next` or authenticated WebSocket — deliver queued allowlisted job.
- `POST /api/worker/jobs/:id/result` — return structured result.

All endpoints need authentication, rate limits, schema validation, origin/CSRF protection where relevant, audit logging and bounded payload sizes. Use HTTPS/WSS only in cloud.

## Implementation phases

### Phase 0 — Baseline and safety
- Create a clean branch/backup.
- Run `npm install` (or the lockfile's supported package manager), `npm run lint`, `npm run build` and existing tests.
- Fix baseline failures before feature work.
- Add server authentication/session strategy before exposing agent execution endpoints publicly.

### Phase 1 — Multi-provider registry + supervisor
- Add provider/model registry and per-agent settings.
- Implement supervisor prompt builder and typed task packet validation.
- Implement deterministic routing rules before model routing.
- Add task persistence and status timeline.
- No shell execution in this phase.

### Phase 2 — Hermes coding agent
- Keep existing Hermes bridge adapter.
- Add task packet -> Hermes prompt adapter.
- Return tool activity and artifacts in structured task result.
- Add timeout, cancellation where supported, idempotency and audit log.

### Phase 3 — Termux Local Worker + OpenCode
- Pair worker using one-time code.
- Outbound authenticated connection only.
- Capability catalog for project listing, read files, patch files, run tests/build in approved project root.
- Add OpenCode as a worker capability and executor.
- Require approval for risky actions; never expose arbitrary shell.

### Phase 4 — Voice companion and wake word
- Android companion app/foreground service.
- Explicit permission and persistent notification.
- Local wake-word detection, short capture and secure transcript handoff.
- Browser push-to-talk remains available.

### Phase 5 — verification and hardening
- Unit tests for routing, prompt construction, policy and state transitions.
- Integration tests with mocked provider/Hermes/worker.
- Test disconnects, duplicate jobs, expired jobs, revoked tokens, timeouts and cancellation.
- Verify no secrets in client bundles/logs and no arbitrary command execution.

## Acceptance criteria

1. A normal voice query goes to the fast Supervisor model and returns a spoken answer.
2. A coding request creates a visible task packet and defaults to Hermes on the paired Termux worker.
3. If Hermes is offline, KYROS reports it and offers OpenCode fallback; it does not silently run commands elsewhere.
4. Each agent can have a different provider/model selected in Settings.
5. A research request uses a search tool and returns source links/citations; a model-only answer must not be labelled live research.
6. Task status, executor, tool activity, changed files and verification results are visible.
7. Wake word is shown as unavailable until the Android companion is paired, permitted and running.
8. Mic can be disabled immediately; no hidden/background recording.
9. Destructive or privileged actions require explicit approval; arbitrary shell from model output is rejected.
10. Existing Study Manager, Chat, Files, Hermes integration and visual design remain functional.

## Master implementation instruction for the coding agent

Upgrade the existing KYROS repository in place. Do not replace the project, redesign the current UI from scratch, remove Study Manager, or fake integrations. First inspect all existing files and establish a passing baseline. Implement Phase 1 and Phase 2 completely, then prepare Phase 3 interfaces. Do not claim Phase 3/4 are working until the Termux worker and Android companion are actually implemented and tested. Keep API keys server-side. Use typed schemas, validation, authentication, audit logs, bounded concurrency, timeouts, cancellation and explicit approvals. Preserve the existing Hermes bridge endpoints. Deliver changes as a multi-file project and a ZIP, with a README documenting environment variables, cloud deployment, Termux worker setup, OpenCode setup, and Android wake-word companion prerequisites. Include test results and a list of features that remain unimplemented.
