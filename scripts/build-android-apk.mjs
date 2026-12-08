#!/usr/bin/env node
/**
 * KYROS Android APK Build Script (Capacitor)
 *
 * Packages the existing KYROS React PWA (`dist/`) into a native Android `.apk`,
 * injects required AndroidManifest.xml permissions (Internet, Network State,
 * Microphone for Voice Assistant, Notifications), applies the dark #050814 theme,
 * syncs web assets, and runs Gradle to assemble the APK.
 *
 * Usage:
 *   npm run build:apk
 *   KYROS_SERVER_URL="https://your-kyros-host.example.com" npm run build:apk
 *   KYROS_SERVER_URL="http://localhost:3000" npm run build:apk   # Termux local companion mode
 *   node scripts/build-android-apk.mjs --release                 # Build release APK
 *   node scripts/build-android-apk.mjs --prepare-only            # Sync Android project without Gradle build
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const args = new Set(process.argv.slice(2));
const isRelease = args.has('--release');
const prepareOnly = args.has('--prepare-only');
const syncNativeOnly = args.has('--sync-native-only');
const serverUrlRaw = (process.env.KYROS_SERVER_URL || '').trim();

const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';
const npxCmd = isWin ? 'npx.cmd' : 'npx';

function run(cmd, cmdArgs, cwd = ROOT) {
  console.log(`\n> ${cmd} ${cmdArgs.join(' ')}`);
  const result = spawnSync(cmd, cmdArgs, {
    cwd,
    stdio: 'inherit',
    shell: isWin,
  });
  if (result.error) {
    throw new Error(`Failed to execute ${cmd}: ${result.error.message}`);
  }
  if (result.status !== 0) {
    throw new Error(`Command failed with exit code ${result.status}: ${cmd} ${cmdArgs.join(' ')}`);
  }
}

function validateServerUrl(raw) {
  if (!raw) return null;
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error(`Invalid KYROS_SERVER_URL: "${raw}". Must be a valid http(s) URL.`);
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('KYROS_SERVER_URL must use https:// or http:// (localhost/LAN only).');
  }
  const host = parsed.hostname.toLowerCase();
  const isLocal =
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.startsWith('192.168.') ||
    host.startsWith('10.');
  if (parsed.protocol === 'http:' && !isLocal) {
    throw new Error('Remote KYROS_SERVER_URL endpoints must use https:// for Android security.');
  }
  return { url: parsed.toString().replace(/\/$/, ''), allowCleartext: parsed.protocol === 'http:' };
}

function updateCapacitorConfig(serverConfig) {
  const configPath = path.join(ROOT, 'capacitor.config.json');
  const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));

  config.appId = config.appId || 'com.kyros.commandcenter';
  config.appName = config.appName || 'KYROS';
  config.webDir = 'dist';
  config.backgroundColor = '#03060c';
  config.server = {
    androidScheme: 'https',
    ...(serverConfig
      ? {
          url: serverConfig.url,
          cleartext: serverConfig.allowCleartext,
        }
      : {}),
  };

  fs.writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`, 'utf8');
  console.log(
    serverConfig
      ? `Configured Capacitor server URL: ${serverConfig.url} (cleartext=${serverConfig.allowCleartext})`
      : 'Configured Capacitor for local bundled offline-first dist/ assets.',
  );
}

function patchAndroidManifest(allowCleartext) {
  const manifestPath = path.join(ROOT, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`AndroidManifest.xml not found at ${manifestPath}`);
  }

  let xml = fs.readFileSync(manifestPath, 'utf8');

  if (!xml.includes('xmlns:tools=')) {
    xml = xml.replace('<manifest', '<manifest xmlns:tools="http://schemas.android.com/tools"');
  }

  const requiredPermissions = [
    '<uses-permission android:name="android.permission.INTERNET" />',
    '<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />',
    '<uses-permission android:name="android.permission.RECORD_AUDIO" />',
    '<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />',
    '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />',
    '<uses-permission android:name="android.permission.CAMERA" />',
    '<uses-permission android:name="android.permission.PACKAGE_USAGE_STATS" tools:ignore="ProtectedPermissions" />',
  ];

  const missingPermissions = requiredPermissions.filter((perm) => {
    const nameMatch = perm.match(/android:name="([^"]+)"/);
    return nameMatch ? !xml.includes(nameMatch[1]) : !xml.includes(perm);
  });
  if (missingPermissions.length > 0) {
    const block = `\n    <!-- KYROS Standalone Voice, Torch, Usage Access & Notification Permissions -->\n    ${missingPermissions.join('\n    ')}\n`;
    xml = xml.replace('</manifest>', `${block}</manifest>`);
  }

  // Optional hardware feature declarations so tablets/devices without mic or flash can still install KYROS
  const optionalFeatures = [
    '<uses-feature android:name="android.hardware.microphone" android:required="false" />',
    '<uses-feature android:name="android.hardware.camera" android:required="false" />',
    '<uses-feature android:name="android.hardware.camera.flash" android:required="false" />',
  ];
  for (const feat of optionalFeatures) {
    const attrName = feat.match(/android:name="([^"]+)"/)?.[1];
    if (attrName && !xml.includes(attrName)) {
      xml = xml.replace('</manifest>', `    ${feat}\n</manifest>`);
    }
  }

  // Configure cleartext traffic strictly when targeting local http://localhost or LAN Termux servers
  if (allowCleartext) {
    if (!xml.includes('android:usesCleartextTraffic')) {
      xml = xml.replace('<application', '<application\n        android:usesCleartextTraffic="true"');
    } else {
      xml = xml.replace(/android:usesCleartextTraffic="(true|false)"/, 'android:usesCleartextTraffic="true"');
    }
  } else if (xml.includes('android:usesCleartextTraffic="true"')) {
    xml = xml.replace('android:usesCleartextTraffic="true"', 'android:usesCleartextTraffic="false"');
  }

  // Declare KyrosAccessibilityService with BIND_ACCESSIBILITY_SERVICE
  if (!xml.includes('KyrosAccessibilityService')) {
    const serviceXml = `
        <!-- KYROS Native Android Accessibility Service for Approved In-App Automation -->
        <service
            android:name=".KyrosAccessibilityService"
            android:exported="true"
            android:label="KYROS Automation Service"
            android:permission="android.permission.BIND_ACCESSIBILITY_SERVICE">
            <intent-filter>
                <action android:name="android.accessibilityservice.AccessibilityService" />
            </intent-filter>
            <meta-data
                android:name="android.accessibilityservice"
                android:resource="@xml/kyros_accessibility_config" />
        </service>
    `;
    xml = xml.replace('</application>', `${serviceXml}</application>`);
  }

  fs.writeFileSync(manifestPath, xml, 'utf8');
  console.log('Patched android/app/src/main/AndroidManifest.xml with KYROS permissions & Accessibility Service.');
}

function copyNativeAccessibilityFiles() {
  const nativeJavaSrc = path.join(ROOT, 'android-native', 'java', 'com', 'kyros', 'commandcenter');
  const nativeJavaDst = path.join(ROOT, 'android', 'app', 'src', 'main', 'java', 'com', 'kyros', 'commandcenter');
  const nativeXmlSrc = path.join(ROOT, 'android-native', 'res', 'xml', 'kyros_accessibility_config.xml');
  const nativeXmlDstDir = path.join(ROOT, 'android', 'app', 'src', 'main', 'res', 'xml');

  if (fs.existsSync(nativeJavaSrc)) {
    fs.mkdirSync(nativeJavaDst, { recursive: true });
    for (const file of [
      'KyrosAccessibilityService.java',
      'KyrosAccessibilityPlugin.java',
      'KyrosUsageStatsPlugin.java',
      'KyrosNativeTtsPlugin.java',
    ]) {
      const src = path.join(nativeJavaSrc, file);
      if (fs.existsSync(src)) {
        fs.copyFileSync(src, path.join(nativeJavaDst, file));
      }
    }
  }

  if (fs.existsSync(nativeXmlSrc)) {
    fs.mkdirSync(nativeXmlDstDir, { recursive: true });
    fs.copyFileSync(nativeXmlSrc, path.join(nativeXmlDstDir, 'kyros_accessibility_config.xml'));
  }

  // Register KYROS native Capacitor plugins inside MainActivity.java
  const mainActivityPath = path.join(nativeJavaDst, 'MainActivity.java');
  if (fs.existsSync(mainActivityPath)) {
    let java = fs.readFileSync(mainActivityPath, 'utf8');
    if (!java.includes('KyrosAccessibilityPlugin')) {
      java = java.replace(
        /public class MainActivity extends BridgeActivity\s*\{\s*\}/,
        `public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(android.os.Bundle savedInstanceState) {
        registerPlugin(KyrosAccessibilityPlugin.class);
        registerPlugin(KyrosUsageStatsPlugin.class);
        registerPlugin(KyrosNativeTtsPlugin.class);
        super.onCreate(savedInstanceState);
    }
}`,
      );
      fs.writeFileSync(mainActivityPath, java, 'utf8');
    } else {
      let updated = java;
      if (!updated.includes('KyrosUsageStatsPlugin')) {
        updated = updated.replace(
          'registerPlugin(KyrosAccessibilityPlugin.class);',
          'registerPlugin(KyrosAccessibilityPlugin.class);\n        registerPlugin(KyrosUsageStatsPlugin.class);',
        );
      }
      if (!updated.includes('KyrosNativeTtsPlugin')) {
        updated = updated.replace(
          'registerPlugin(KyrosAccessibilityPlugin.class);',
          'registerPlugin(KyrosAccessibilityPlugin.class);\n        registerPlugin(KyrosNativeTtsPlugin.class);',
        );
      }
      if (updated !== java) {
        fs.writeFileSync(mainActivityPath, updated, 'utf8');
      }
    }
  }

  console.log('Synced native Android Accessibility, UsageStats & NativeTTS Capacitor plugins into android/ project.');
}

function patchAndroidThemeColors() {
  const resValuesDir = path.join(ROOT, 'android', 'app', 'src', 'main', 'res', 'values');
  const colorsPath = path.join(resValuesDir, 'colors.xml');
  if (!fs.existsSync(resValuesDir)) return;

  const colorsXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="colorPrimary">#03060c</color>
    <color name="colorPrimaryDark">#03060c</color>
    <color name="colorAccent">#00F0FF</color>
</resources>
`;
  fs.writeFileSync(colorsPath, colorsXml, 'utf8');
  console.log('Updated Android status bar & accent colors (#03060c / #00F0FF).');
}

function patchAndroidGradleForJava21() {
  const appGradlePath = path.join(ROOT, 'android', 'app', 'build.gradle');
  if (!fs.existsSync(appGradlePath)) return;
  let gradle = fs.readFileSync(appGradlePath, 'utf8');
  if (!gradle.includes('compileOptions')) {
    gradle = gradle.replace(
      'android {',
      `android {\n    compileOptions {\n        sourceCompatibility JavaVersion.VERSION_21\n        targetCompatibility JavaVersion.VERSION_21\n    }`,
    );
    fs.writeFileSync(appGradlePath, gradle, 'utf8');
    console.log('Configured android/app/build.gradle compileOptions for Java 21.');
  }
}

function checkCapacitorInstalled() {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const allDeps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
  return Boolean(
    allDeps['@capacitor/core'] &&
      allDeps['@capacitor/cli'] &&
      allDeps['@capacitor/android'] &&
      allDeps['@capacitor/preferences'],
  );
}

function checkAndroidBuildToolchain() {
  const javaCheck = spawnSync('java', ['-version'], { stdio: 'pipe', shell: isWin });
  if (javaCheck.error || javaCheck.status !== 0) {
    throw new Error(
      'Java JDK 21 (or 17+) was not found in PATH. Install JDK 21 (recommended for Node 22 + Capacitor Android) before compiling the APK, or re-run with --prepare-only.',
    );
  }
  const sdkDir = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
  const localProps = path.join(ROOT, 'android', 'local.properties');
  if (!sdkDir && !fs.existsSync(localProps)) {
    throw new Error(
      'Android SDK not detected (ANDROID_HOME / ANDROID_SDK_ROOT not set). Install Android Studio / Android SDK Command-Line Tools, or run with --prepare-only and open ./android in Android Studio.',
    );
  }
}

async function main() {
  console.log('=== KYROS Standalone Android APK Packager (Capacitor · Java 21 · Node 22) ===');

  const serverConfig = validateServerUrl(serverUrlRaw);

  if (syncNativeOnly) {
    console.log('Syncing native Android Accessibility Service, Torch plugin, Manifest & Java 21 config...');
    copyNativeAccessibilityFiles();
    patchAndroidManifest(Boolean(serverConfig?.allowCleartext));
    patchAndroidThemeColors();
    patchAndroidGradleForJava21();
    return;
  }

  // 1. Install Capacitor packages if not already present
  if (!checkCapacitorInstalled()) {
    console.log('Installing @capacitor/core, @capacitor/android, @capacitor/preferences, and @capacitor/cli...');
    run(npmCmd, ['install', '@capacitor/core', '@capacitor/android', '@capacitor/preferences']);
    run(npmCmd, ['install', '-D', '@capacitor/cli']);
  }

  // 2. Build the production React PWA bundle into dist/
  console.log('\nStep 1/5: Building production KYROS React PWA bundle...');
  run(npmCmd, ['run', 'build']);

  // 3. Update capacitor.config.json
  console.log('\nStep 2/5: Applying Capacitor configuration...');
  updateCapacitorConfig(serverConfig);

  // 4. Add Android native platform if missing
  const androidDir = path.join(ROOT, 'android');
  if (!fs.existsSync(androidDir)) {
    console.log('\nStep 3/5: Creating native Android project...');
    run(npxCmd, ['cap', 'add', 'android']);
  } else {
    console.log('\nStep 3/5: Existing android/ project detected — preserving native setup.');
  }

  // 5. Patch AndroidManifest.xml permissions, copy Accessibility Service, & sync web assets
  console.log('\nStep 4/5: Configuring AndroidManifest, Accessibility Service, and syncing dist/...');
  copyNativeAccessibilityFiles();
  patchAndroidManifest(Boolean(serverConfig?.allowCleartext));
  patchAndroidThemeColors();
  patchAndroidGradleForJava21();
  run(npxCmd, ['cap', 'sync', 'android']);

  if (prepareOnly) {
    console.log('\nAndroid project is synced and ready!');
    console.log('Next: Open ./android in Android Studio or run: npx cap open android');
    return;
  }

  // 6. Compile APK using Gradle
  console.log(`\nStep 5/5: Compiling Android ${isRelease ? 'release' : 'debug'} APK via Gradle...`);
  checkAndroidBuildToolchain();

  const gradlew = isWin ? 'gradlew.bat' : './gradlew';
  const task = isRelease ? 'assembleRelease' : 'assembleDebug';
  run(gradlew, [task], androidDir);

  const apkRelative = isRelease
    ? path.join('android', 'app', 'build', 'outputs', 'apk', 'release', 'app-release-unsigned.apk')
    : path.join('android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');

  console.log('\n=== Build Complete ===');
  console.log(`APK output path: ${apkRelative}`);
}

main().catch((err) => {
  console.error(`\n[KYROS APK Build Error] ${err.message}`);
  process.exit(1);
});
