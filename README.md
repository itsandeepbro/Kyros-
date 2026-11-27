# KYROS — Personal AI Command Center

**KYROS** is a local-first, responsive full-stack Personal AI Command Center and Intelligent Study Manager. Built with a dark futuristic glass interface, KYROS unifies multi-provider AI chat, deterministic command routing, real host system telemetry, voice interaction, and a complete academic workflow into a single mobile-first web application that runs seamlessly on **Android (Termux)** as well as desktop browsers.

---

## Table of Contents

- [Core Features](#core-features)
  - [1. Command Center & KYROS Core](#1-command-center--kyros-core)
  - [2. Personal AI Assistant](#2-personal-ai-assistant)
  - [3. Intelligent Study Manager](#3-intelligent-study-manager)
  - [4. Voice Assistant](#4-voice-assistant)
  - [5. Workspace, Operations & Telemetry](#5-workspace-operations--telemetry)
  - [6. Optional Hermes Bridge](#6-optional-hermes-bridge)
- [Security & Privacy Architecture](#security--privacy-architecture)
- [Installation on Android Mobile (Termux)](#installation-on-android-mobile-termux)
  - [Optional Termux Power-User Tips](#optional-termux-power-user-tips)
  - [Termux Troubleshooting](#termux-troubleshooting)
- [Installation on Desktop (Linux / macOS / Windows)](#installation-on-desktop-linux--macos--windows)
- [Environment Variables Reference](#environment-variables-reference)
- [Scripts & Testing](#scripts--testing)
- [Tech Stack & Project Structure](#tech-stack--project-structure)
- [Known Limitations](#known-limitations)

---

## Core Features

### 1. Command Center & KYROS Core
- **Animated KYROS Core Orb**: Reactive 6-state status core (`Idle`, `Listening`, `Thinking`, `Executing`, `Waiting for Approval`, `Error`) that respects OS reduced-motion settings.
- **Global Command Bar**: Natural-language command router classifying requests deterministically into:
  - `DIRECT` — instant local navigation, study actions, timers, or allowlisted web app launches
  - `AI` — routes open-ended prompts to the active AI provider
  - `HERMES` — delegates external agent workflows when an optional Hermes bridge is connected
  - `APPROVAL_REQUIRED` — enforces a **T0–T3 safety policy** before mutating or sensitive actions
- **Live Task Ribbon**: Tracks active operations (focus timers, AI streaming generations, running tasks) with one-click cancellation.
- **Responsive Multi-Device Layout**: Bottom navigation bar on mobile, compact rail on tablets, and full sidebar + collapsible live Activity Panel on desktop.

### 2. Personal AI Assistant
- **Multi-Provider Architecture** (proxied strictly through the backend server):
  - **Google Gemini** (`@google/genai`)
  - **Local Ollama** — supports both Native (`/api/chat`) and OpenAI-compatible (`/v1/chat/completions`) endpoints with configurable base URL and timeouts
  - **OpenAI-Compatible APIs** — configurable base URL, model, and server-side API key
- **Full Chat Experience**: Multiple persistent conversations, Server-Sent Events (SSE) streaming, Stop Generation, Regenerate, Copy, Text-to-Speech read-aloud, message timestamps, model/provider badges, and safe Markdown + code block rendering.
- **Real Connection Testing**: Tests actual chat completion rather than relying on model-list checks alone.

### 3. Intelligent Study Manager
A complete, local-first academic productivity suite with 9 dedicated modules:
- **Overview**: Daily target vs. completed progress ring, subject completion breakdown, upcoming exam countdown, and quick-launch study actions.
- **Study Planner**: Today, This Week, and Calendar views with 8 task categories (`Concept`, `Notes`, `Practice`, `PYQs`, `Revision`, `Test`, `Assignment`, `Mock Analysis`), priority levels, and completion tracking.
- **Syllabus Center**: Tracks every subject and chapter through the 5-stage **C → N → Q → T → R** mastery pipeline (`Concept`, `Notes`, `Questions`, `Test`, `Revision`), plus topic checklists, confidence/difficulty/priority ratings, and JSON syllabus import/export.
- **Spaced Revision Engine**: Schedules and queues chapter revisions using spaced repetition intervals.
- **Mistake Notebook**: Logs mistakes across 7 error categories (Conceptual, Formula, Calculation, Silly, Reading, Time Pressure, Memory Gap) with automatic retry scheduling.
- **Tests & Analytics**: Honest empty states (zero fabricated scores) with real SVG performance trend charts once test logs are recorded.
- **Focus Room**: Distraction-free Pomodoro / custom focus timer synced with the global Task Ribbon.
- **Exam Countdown**: Tracks upcoming board/competitive exams with daily countdowns and readiness context.
- **AI Study Coach**: Permission-gated academic coach that only reads the study modules you explicitly authorize (e.g., Syllabus, Weak Chapters, Mistakes, Planner) to generate focused plans and revision strategies.

### 4. Voice Assistant
- **Push-to-Talk Voice Overlay**: Browser Web Speech Recognition (STT) and Speech Synthesis (TTS) supporting `en-IN`, `en-US`, and `hi-IN`.
- Gracefully falls back to text command entry on browsers without Web Speech support.

### 5. Workspace, Operations & Telemetry
- **File Workspace**: Local-first IndexedDB document & note vault with folder organization, search, upload/creation, and a recoverable Trash bin (protected by T2 approval prompts).
- **System Monitor**: Real live host CPU usage, logical cores, RAM allocation, process RSS, and uptime served from `/api/system/metrics`, alongside real browser Storage Quota, Battery API, and online/network status—never mocked.
- **Memory Vault**: Persistent user preferences and contextual facts remembered across sessions.
- **Automations & Shortcuts**: Quick-run workflows and app launcher shortcuts.
- **Terminal / Activity Log & Task History**: Filterable audit trail of executed commands, approvals, denials, and errors.
- **Settings & Backup/Restore**: Provider selection, voice/study preferences, and full one-click JSON Backup & Restore for all local IndexedDB/localStorage data.

### 6. Optional Hermes Bridge
- Non-destructive adapter (`/api/hermes/discover` & `/api/hermes/delegate`) for connecting an external Hermes agent service.
- Operates cleanly in `Optional · Standby` mode when not configured and never modifies or overwrites existing local Hermes installations.

---

## Security & Privacy Architecture

- **Server-Side Secret Isolation**: API keys (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `HERMES_API_KEY`) are read strictly on the Node.js/Express server from environment variables and are never sent to or stored in the browser.
- **T0–T3 Command Safety Policy**: Destructive or sensitive operations require explicit user confirmation via the Approval Modal; no arbitrary shell execution is exposed to the frontend.
- **Outbound URL Validation**: Custom provider and Hermes URLs are validated server-side to block unsafe URI schemes and cloud metadata/link-local addresses.
- **Safe Markdown Rendering**: AI messages and code blocks are parsed into native React elements without raw HTML injection.
- **Local-First Persistence**: Conversations, study records, files, and memory stay on your device (IndexedDB + `localStorage`) with manual JSON export/import.

---

## Installation on Android Mobile (Termux)

You can run KYROS directly on your Android phone using **Termux** and open it in Chrome, Brave, or Firefox as a fast local web app.

### Prerequisites
- Android 8.0+ (recommended: 4 GB RAM or higher)
- **Termux installed from [F-Droid](https://f-droid.org/packages/com.termux/) or [GitHub Releases](https://github.com/termux/termux-app/releases)**  
  > **Important:** Do **not** install Termux from the Google Play Store—that version is deprecated and package repositories will fail.

### Step 1: Update Termux & Install Dependencies
Open Termux and run:

```bash
pkg update && pkg upgrade -y
pkg install -y git nodejs-lts
```

Verify Node.js and npm are installed (Node 20+ recommended):

```bash
node -v
npm -v
```

*(Optional)* Grant Termux access to shared Android storage if you want to back up or move `.env` / exported JSON files easily:

```bash
termux-setup-storage
```

### Step 2: Clone the Repository
Replace `<YOUR_GITHUB_USERNAME>/<YOUR_REPO_NAME>` with your repository URL:

```bash
git clone https://github.com/<YOUR_GITHUB_USERNAME>/<YOUR_REPO_NAME>.git kyros
cd kyros
```

### Step 3: Install Project Packages
```bash
npm install
```

### Step 4: Configure Environment Variables
Copy the example environment file:

```bash
cp .env.example .env
```

Edit `.env` using `nano` (install it with `pkg install -y nano` if needed):

```bash
nano .env
```

Add your **Gemini API key** (or your local Ollama / OpenAI-compatible settings):

```env
GEMINI_API_KEY="your_actual_gemini_api_key_here"
APP_URL="http://localhost:3000"

# Optional: Local Ollama (running on Termux or another PC on your Wi-Fi)
OLLAMA_BASE_URL="http://127.0.0.1:11434"
OLLAMA_MODEL="llama3.2"

# Optional: OpenAI-compatible provider
OPENAI_BASE_URL=""
OPENAI_API_KEY=""
OPENAI_MODEL="gpt-4o-mini"

# Optional: External Hermes bridge
HERMES_BASE_URL=""
HERMES_API_KEY=""
```

Save and exit `nano`: press `Ctrl + O`, hit `Enter`, then press `Ctrl + X`.

### Step 5: Build & Run KYROS on Termux
For Android devices, **production mode is strongly recommended** because it pre-builds the frontend once and uses significantly less RAM and battery than Vite dev mode:

```bash
npm run build
NODE_ENV=production npm start
```

*(Alternatively, if you are actively modifying code on your phone, you can run `npm run dev`.)*

When ready, Termux will display:

```text
KYROS Command Center listening on http://localhost:3000
```

### Step 6: Open KYROS on Your Phone
1. Open **Chrome**, **Brave**, or **Firefox** on your Android phone.
2. Navigate to:
   ```text
   http://localhost:3000
   ```
3. *(Recommended)* Tap the browser menu (**⋮**) → **Add to Home screen** so KYROS launches like a native full-screen mobile app.

---

### Optional Termux Power-User Tips

#### 1. Prevent Android from Sleeping the Server
Run this in Termux before starting KYROS so Android keeps Node.js alive while you switch to your browser:

```bash
termux-wake-lock
```
*(Disable later with `termux-wake-unlock`.)*

#### 2. Keep KYROS Running in a Background Session (`tmux`)
```bash
pkg install -y tmux
tmux new -s kyros
cd ~/kyros && NODE_ENV=production npm start
```
Detach without stopping the server: press `Ctrl + B`, then `D`. Reattach anytime with `tmux attach -t kyros`.

#### 3. Create a One-Word `kyros` Launch Command
Add a shortcut alias to your Termux shell:

```bash
echo 'alias kyros="cd ~/kyros && NODE_ENV=production npm start"' >> ~/.bashrc
source ~/.bashrc
```
Now you can simply type `kyros` whenever you open Termux.

#### 4. Connect to Ollama Running on Your PC Over Wi-Fi
If your PC and Android phone are on the same Wi-Fi network:
1. Start Ollama on your PC listening on all interfaces (`OLLAMA_HOST=0.0.0.0 ollama serve`).
2. Set `OLLAMA_BASE_URL="http://<YOUR_PC_LOCAL_IP>:11434"` in your Termux `.env` (or configure it directly inside **KYROS → Settings → AI Providers**).

---

### Termux Troubleshooting

| Issue | Solution |
| --- | --- |
| **`npm run build` runs out of memory on low-RAM phones** | Increase Node's heap limit: `NODE_OPTIONS="--max-old-space-size=1536" npm run build` |
| **Port `3000` already in use (`EADDRINUSE`)** | Start on another port: `PORT=3001 NODE_ENV=production npm start` and visit `http://localhost:3001` |
| **Termux killed in background by Android battery saver** | Run `termux-wake-lock` and set **Android Settings → Apps → Termux → Battery → Unrestricted** |
| **`git` or `node` not found** | Re-run `pkg update && pkg install -y git nodejs-lts` |
| **Voice input microphone permission prompt doesn't appear** | Access via `http://localhost:3000` (browsers treat `localhost` as a secure context for Web Speech API; plain LAN HTTP IPs will disable microphone APIs) |

---

## Installation on Desktop (Linux / macOS / Windows)

### Prerequisites
- **Node.js 20+** and **npm**
- **Git**

### Setup & Run
```bash
# 1. Clone the repository
git clone https://github.com/<YOUR_GITHUB_USERNAME>/<YOUR_REPO_NAME>.git kyros
cd kyros

# 2. Install dependencies
npm install

# 3. Configure environment variables
cp .env.example .env
# Edit .env and set GEMINI_API_KEY (and any optional providers)

# 4. Run in development mode (Express API + Vite middleware on port 3000)
npm run dev
```

For production builds on desktop or servers:

```bash
npm run build
NODE_ENV=production npm start
```

Open **`http://localhost:3000`** in your browser.

---

## Environment Variables Reference

All secrets remain server-side in `.env` (never commit `.env` to GitHub).

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | For Gemini AI | — | Server-side Google Gemini API key |
| `PORT` | No | `3000` | Port for the Express + frontend server |
| `APP_URL` | No | `http://localhost:3000` | Application base URL |
| `OLLAMA_BASE_URL` | No | `http://127.0.0.1:11434` | Local or LAN Ollama server URL |
| `OLLAMA_MODEL` | No | `llama3.2` | Default Ollama model name |
| `OPENAI_BASE_URL` | No | — | Base URL for an OpenAI-compatible API |
| `OPENAI_API_KEY` | No | — | Server-side API key for OpenAI-compatible API |
| `OPENAI_MODEL` | No | `gpt-4o-mini` | Default OpenAI-compatible model name |
| `HERMES_BASE_URL` | No | — | Optional external Hermes agent bridge URL |
| `HERMES_API_KEY` | No | — | Optional server-side Bearer token for Hermes |

---

## Scripts & Testing

| Command | Description |
| --- | --- |
| `npm run dev` | Starts Express + Vite middleware dev server on port `3000` |
| `npm run build` | Builds the optimized production frontend bundle into `dist/` |
| `NODE_ENV=production npm start` | Serves the production `dist/` bundle and Express API on port `3000` |
| `npm run lint` | Runs strict TypeScript type-checking (`tsc --noEmit`) |
| `npx tsx --test src/core/kyros.test.ts` | Runs core unit tests (command routing, T0–T3 tiers, study math, spaced revisions, AI coach permissions) |

---

## Tech Stack & Project Structure

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide Icons, Motion
- **Backend**: Node.js, Express 4, `tsx`, `@google/genai`, `dotenv`
- **Storage**: Local-first IndexedDB + `localStorage` with JSON backup/restore

```text
kyros/
├── server.ts                  # Express API (AI proxy, real OS metrics, Hermes adapter, Vite/static serving)
├── index.html                 # App shell & typography
├── .env.example               # Environment variable template
├── package.json               # Scripts & dependencies
└── src/
    ├── App.tsx                # Responsive shell, navigation, Task Ribbon, live Activity Panel
    ├── index.css              # KYROS dark glass theme & reduced-motion-safe core animations
    ├── types/kyros.ts         # Domain TypeScript interfaces
    ├── core/
    │   ├── commandRouter.ts   # Deterministic DIRECT / AI / HERMES / APPROVAL (T0-T3) router
    │   ├── studyLogic.ts      # C->N->Q->T->R math, spaced revision, weak chapters, coach permissions
    │   ├── persistence.ts     # IndexedDB + localStorage persistence & JSON backup/restore
    │   ├── aiClient.ts        # Streaming SSE & backend API client
    │   ├── deviceCapabilities.ts # Real browser telemetry & capability detection
    │   └── kyros.test.ts      # Node unit tests for pure core logic
    ├── components/            # KyrosCoreOrb, GlobalCommandBar, VoiceOverlay, ApprovalModal, MarkdownRenderer
    └── views/                 # Home, AI Chat, Study Manager (9 modules), Files, Terminal, More, Settings
```

---

## Known Limitations

- **Browser Sandbox vs. Native Android OS**: Running in a mobile browser provides full local workspace storage, AI chat, study management, and host telemetry from Termux, but direct Android app intents, full `/sdcard` browsing, and native OS background scheduling require a dedicated Android/Termux native bridge. Unavailable native capabilities are clearly labeled rather than simulated.
- **Voice Recognition Support**: Web Speech STT/TTS depends on browser support and microphone access; unsupported browsers fall back smoothly to text input.
- **Local AI Models on Mobile**: Running Ollama directly inside Termux requires significant RAM/CPU; on mid-range phones, using Gemini API or pointing `OLLAMA_BASE_URL` to a PC on your local Wi-Fi provides the best experience.
