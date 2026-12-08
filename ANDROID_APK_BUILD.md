# Building a Native Android `.apk` for KYROS (Capacitor)

This guide explains how to package the existing **KYROS React PWA** (`dist/`) into a native Android `.apk` using **Capacitor**—either automatically via the included build script or step-by-step manually.

> **Important Backend Note:** KYROS has a React frontend (`dist/`) and a Node.js Express backend (`server.ts`) that proxies AI providers (Gemini, Ollama, OpenAI-compatible), Hermes bridge calls, and live OS telemetry.
> - **Offline-Only APK (default):** Study Manager, Planner, Syllabus, Focus Room, Mistake Notebook, Memory Vault, and IndexedDB Files work 100% offline inside the APK.
> - **Full AI + Telemetry APK:** Set `KYROS_SERVER_URL` to your deployed HTTPS KYROS server (or `http://localhost:3000` when running `server.ts` locally in Termux on the same phone).

---

## Prerequisites (On Windows, macOS, or Linux PC)

1. **Node.js 20+** and **npm**
2. **Java JDK 17** (or higher)
3. **Android Studio** (or Android SDK Command-Line Tools with `ANDROID_HOME` configured)

---

## Option 1: Automated Build Script (Recommended)

Run the included script from the project root:

```bash
# 1. Install project dependencies
npm install

# 2A. Build a Debug APK connected to your live HTTPS KYROS server (recommended for full AI features)
KYROS_SERVER_URL="https://your-kyros-server.example.com" npm run build:apk

# 2B. Or build a Debug APK connected to a local Termux server on the same Android phone
KYROS_SERVER_URL="http://localhost:3000" npm run build:apk

# 2C. Or build an Offline-First Debug APK (bundles dist/ directly inside the APK)
npm run build:apk
```

### Additional Flags
- **Prepare Android project without running Gradle** (to open in Android Studio):
  ```bash
  node scripts/build-android-apk.mjs --prepare-only
  npx cap open android
  ```
- **Build an unsigned Release APK**:
  ```bash
  node scripts/build-android-apk.mjs --release
  ```

### Output `.apk` Location
- **Debug APK:** `android/app/build/outputs/apk/debug/app-debug.apk`
- **Release APK:** `android/app/build/outputs/apk/release/app-release-unsigned.apk`

Transfer the `.apk` to your Android phone and tap it to install (enable *Install unknown apps* if prompted).

---

## Option 2: Manual Step-by-Step Setup with Capacitor

### Step 1: Build the KYROS Production Bundle
```bash
npm install
npm run build
```

### Step 2: Install Capacitor & Add the Android Platform
```bash
npm install @capacitor/core @capacitor/android
npm install -D @capacitor/cli
npx cap add android
```
*(This repository already includes `capacitor.config.json` with `appId: "com.kyros.commandcenter"`, `appName: "KYROS"`, `webDir: "dist"`, and dark `#050814` background/splash settings.)*

### Step 3: Add Required Android Manifest Permissions
Open `android/app/src/main/AndroidManifest.xml` and ensure the following permissions exist inside `<manifest> ... </manifest>`:

```xml
<!-- Network access for AI providers, Hermes bridge, and live telemetry -->
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />

<!-- Microphone access for KYROS Push-to-Talk Voice Assistant -->
<uses-permission android:name="android.permission.RECORD_AUDIO" />
<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />

<!-- Study reminder & alert notifications (Android 13+ / API 33+) -->
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />

<!-- Keep microphone optional so tablets/devices without a mic can still install -->
<uses-feature android:name="android.hardware.microphone" android:required="false" />
```

#### Local HTTP / Termux Companion Configuration (Only If Using `http://localhost:3000`)
If you configure `"url": "http://localhost:3000"` in `capacitor.config.json`, also add `android:usesCleartextTraffic="true"` to the `<application>` tag in `AndroidManifest.xml`. For production `https://` servers, leave cleartext traffic disabled (`false`).

### Step 4: Configure App Icons & Splash Colors
- **Status Bar & Accent Colors:** Update `android/app/src/main/res/values/colors.xml`:
  ```xml
  <resources>
      <color name="colorPrimary">#050814</color>
      <color name="colorPrimaryDark">#050814</color>
      <color name="colorAccent">#22D3EE</color>
  </resources>
  ```
- **Launcher Icons:** Generate adaptive Android launcher icons from `public/pwa-512x512.png` (and `public/pwa-maskable-512x512.png` for the adaptive foreground) using `@capacitor/assets`:
  ```bash
  npx @capacitor/assets generate --android
  ```
  *(Or right-click `app/res` → **New → Image Asset** in Android Studio and select `public/pwa-maskable-512x512.png`.)*

### Step 5: Sync Assets & Compile the `.apk`
```bash
npx cap sync android
cd android
./gradlew assembleDebug
```
On Windows PowerShell/CMD:
```powershell
npx cap sync android
cd android
.\gradlew.bat assembleDebug
```

---

## Signing a Release `.apk` for Distribution

1. Create a signing keystore (once):
   ```bash
   keytool -genkey -v -keystore kyros-release.keystore -alias kyros -keyalg RSA -keysize 2048 -validity 10000
   ```
2. Open `./android` in **Android Studio** → **Build → Generate Signed Bundle / APK → APK** → select `kyros-release.keystore` and choose **release**.
3. Never commit `.keystore` files or signing passwords to Git.
