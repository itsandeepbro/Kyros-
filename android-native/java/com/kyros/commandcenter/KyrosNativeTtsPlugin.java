package com.kyros.commandcenter;

import android.os.Build;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

/**
 * KYROS Native Android Text-To-Speech Plugin
 *
 * Uses Android's built-in android.speech.tts.TextToSpeech engine, inspects
 * installed offline voice packs truthfully (isNetworkConnectionRequired == false
 * and not missing voice data), supports multi-language voice selection, speed,
 * pitch, volume, stop, and utterance completion events.
 */
@CapacitorPlugin(name = "KyrosNativeTts")
public class KyrosNativeTtsPlugin extends Plugin {
    private TextToSpeech tts;
    private boolean initialized = false;
    private boolean initFailed = false;
    private String initError = "";
    private final List<Runnable> pendingInitCallbacks = new ArrayList<>();

    private synchronized void ensureInitialized(Runnable onReady) {
        if (initialized || initFailed) {
            onReady.run();
            return;
        }
        pendingInitCallbacks.add(onReady);
        if (tts != null) {
            return;
        }

        try {
            tts = new TextToSpeech(getContext().getApplicationContext(), status -> {
                List<Runnable> callbacks;
                synchronized (KyrosNativeTtsPlugin.this) {
                    if (status == TextToSpeech.SUCCESS) {
                        initialized = true;
                        initFailed = false;
                        initError = "";
                        attachUtteranceListener();
                    } else {
                        initialized = false;
                        initFailed = true;
                        initError = "Android TextToSpeech engine failed to initialize (status=" + status + ").";
                    }
                    callbacks = new ArrayList<>(pendingInitCallbacks);
                    pendingInitCallbacks.clear();
                }
                for (Runnable cb : callbacks) {
                    cb.run();
                }
            });
        } catch (Exception e) {
            initialized = false;
            initFailed = true;
            initError = e.getMessage() != null ? e.getMessage() : "Unable to construct TextToSpeech.";
            List<Runnable> callbacks = new ArrayList<>(pendingInitCallbacks);
            pendingInitCallbacks.clear();
            for (Runnable cb : callbacks) {
                cb.run();
            }
        }
    }

    private void attachUtteranceListener() {
        if (tts == null) return;
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override
            public void onStart(String utteranceId) {
                JSObject payload = new JSObject();
                payload.put("utteranceId", utteranceId != null ? utteranceId : "");
                notifyListeners("ttsStart", payload);
            }

            @Override
            public void onDone(String utteranceId) {
                JSObject payload = new JSObject();
                payload.put("utteranceId", utteranceId != null ? utteranceId : "");
                notifyListeners("ttsDone", payload);
            }

            @Override
            @Deprecated
            public void onError(String utteranceId) {
                JSObject payload = new JSObject();
                payload.put("utteranceId", utteranceId != null ? utteranceId : "");
                payload.put("error", "Android TTS playback failed.");
                notifyListeners("ttsError", payload);
            }

            @Override
            public void onError(String utteranceId, int errorCode) {
                JSObject payload = new JSObject();
                payload.put("utteranceId", utteranceId != null ? utteranceId : "");
                payload.put("errorCode", errorCode);
                payload.put("error", "Android TTS playback error (code=" + errorCode + ").");
                notifyListeners("ttsError", payload);
            }

            @Override
            public void onStop(String utteranceId, boolean interrupted) {
                JSObject payload = new JSObject();
                payload.put("utteranceId", utteranceId != null ? utteranceId : "");
                payload.put("interrupted", interrupted);
                notifyListeners("ttsDone", payload);
            }
        });
    }

    private boolean isVoiceInstalledOffline(Voice voice) {
        if (voice == null) return false;
        if (voice.isNetworkConnectionRequired()) return false;
        Set<String> features = voice.getFeatures();
        if (features != null && features.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) {
            return false;
        }
        return true;
    }

    private JSObject serializeVoice(Voice voice) {
        JSObject obj = new JSObject();
        obj.put("name", voice.getName());
        Locale loc = voice.getLocale();
        obj.put("locale", loc != null ? loc.toLanguageTag() : "");
        obj.put("quality", voice.getQuality());
        obj.put("latency", voice.getLatency());
        obj.put("networkRequired", voice.isNetworkConnectionRequired());
        obj.put("offlineAvailable", isVoiceInstalledOffline(voice));
        return obj;
    }

    private Locale parseLocale(String langTag) {
        if (langTag == null || langTag.trim().isEmpty()) {
            return new Locale("en", "IN");
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            return Locale.forLanguageTag(langTag.replace('_', '-'));
        }
        String[] parts = langTag.split("[-_]");
        return parts.length >= 2 ? new Locale(parts[0], parts[1]) : new Locale(parts[0]);
    }

    @PluginMethod
    public void checkAvailability(PluginCall call) {
        ensureInitialized(() -> {
            JSObject result = new JSObject();
            result.put("supported", true);
            result.put("initialized", initialized);
            if (!initialized || tts == null) {
                result.put("offlineAvailable", false);
                result.put("offlineVoiceCount", 0);
                result.put("totalVoiceCount", 0);
                result.put("installedLanguages", new JSArray());
                result.put("enginePackage", "");
                result.put("message", initError.isEmpty() ? "Android TTS unavailable." : initError);
                call.resolve(result);
                return;
            }

            int totalVoices = 0;
            int offlineVoices = 0;
            Set<String> installedLocales = new HashSet<>();
            try {
                Set<Voice> voices = tts.getVoices();
                if (voices != null) {
                    totalVoices = voices.size();
                    for (Voice v : voices) {
                        if (isVoiceInstalledOffline(v)) {
                            offlineVoices++;
                            if (v.getLocale() != null) {
                                installedLocales.add(v.getLocale().toLanguageTag());
                            }
                        }
                    }
                }
            } catch (Exception ignored) {
                // Keep truthful zero counts when OS restricts voice enumeration
            }

            JSArray langs = new JSArray();
            for (String lang : installedLocales) {
                langs.put(lang);
            }

            String defaultEngine = "";
            try {
                defaultEngine = tts.getDefaultEngine() != null ? tts.getDefaultEngine() : "";
            } catch (Exception ignored) {}

            result.put("offlineAvailable", offlineVoices > 0);
            result.put("offlineVoiceCount", offlineVoices);
            result.put("totalVoiceCount", totalVoices);
            result.put("installedLanguages", langs);
            result.put("enginePackage", defaultEngine);
            result.put("message", offlineVoices > 0
                ? "Android Native TTS ready with " + offlineVoices + " installed offline voice(s)."
                : "Android Native TTS initialized, but no offline voice packs are installed.");
            call.resolve(result);
        });
    }

    @PluginMethod
    public void getVoices(PluginCall call) {
        ensureInitialized(() -> {
            JSObject result = new JSObject();
            JSArray list = new JSArray();
            if (initialized && tts != null) {
                try {
                    Set<Voice> voices = tts.getVoices();
                    if (voices != null) {
                        for (Voice v : voices) {
                            list.put(serializeVoice(v));
                        }
                    }
                } catch (Exception ignored) {}
            }
            result.put("voices", list);
            result.put("initialized", initialized);
            call.resolve(result);
        });
    }

    @PluginMethod
    public void speak(PluginCall call) {
        final String text = call.getString("text", "").trim();
        if (text.isEmpty()) {
            call.reject("Text is required for speech playback.");
            return;
        }
        final String language = call.getString("language", "en-IN");
        final String requestedVoiceName = call.getString("voiceName", "");
        final boolean preferOffline = Boolean.TRUE.equals(call.getBoolean("preferOffline", false));
        final float rate = Math.max(0.5f, Math.min(2.0f, call.getFloat("rate", 1.0f)));
        final float pitch = Math.max(0.5f, Math.min(2.0f, call.getFloat("pitch", 1.0f)));
        final float volume = Math.max(0.0f, Math.min(1.0f, call.getFloat("volume", 1.0f)));
        final String utteranceId = call.getString("utteranceId", "kyros-" + UUID.randomUUID().toString());

        ensureInitialized(() -> {
            if (!initialized || tts == null) {
                call.reject(initError.isEmpty() ? "Android TextToSpeech is not initialized." : initError);
                return;
            }

            try {
                Locale targetLocale = parseLocale(language);
                Voice selectedVoice = null;
                Set<Voice> voices = tts.getVoices();
                if (voices != null) {
                    if (requestedVoiceName != null && !requestedVoiceName.isEmpty()) {
                        for (Voice v : voices) {
                            if (v.getName().equals(requestedVoiceName)) {
                                selectedVoice = v;
                                break;
                            }
                        }
                    }
                    if (selectedVoice == null) {
                        for (Voice v : voices) {
                            if (v.getLocale() != null
                                && v.getLocale().getLanguage().equalsIgnoreCase(targetLocale.getLanguage())) {
                                boolean offlineOk = isVoiceInstalledOffline(v);
                                if (preferOffline && !offlineOk) continue;
                                boolean countryMatches = targetLocale.getCountry() != null
                                    && !targetLocale.getCountry().isEmpty()
                                    && targetLocale.getCountry().equalsIgnoreCase(v.getLocale().getCountry());
                                if (selectedVoice == null || (countryMatches && offlineOk)) {
                                    selectedVoice = v;
                                    if (countryMatches && offlineOk) break;
                                }
                            }
                        }
                    }
                }

                if (selectedVoice != null) {
                    if (preferOffline && !isVoiceInstalledOffline(selectedVoice)) {
                        call.reject("Requested language voice is not installed for offline playback.");
                        return;
                    }
                    tts.setVoice(selectedVoice);
                } else {
                    int langStatus = tts.setLanguage(targetLocale);
                    if (langStatus == TextToSpeech.LANG_MISSING_DATA || langStatus == TextToSpeech.LANG_NOT_SUPPORTED) {
                        call.reject("Language package not installed or unsupported on this Android device: " + language);
                        return;
                    }
                }

                tts.setSpeechRate(rate);
                tts.setPitch(pitch);

                Bundle params = new Bundle();
                params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, volume);

                int speakStatus = tts.speak(text, TextToSpeech.QUEUE_FLUSH, params, utteranceId);
                if (speakStatus != TextToSpeech.SUCCESS) {
                    call.reject("Android TextToSpeech.speak returned error status " + speakStatus);
                    return;
                }

                JSObject res = new JSObject();
                res.put("ok", true);
                res.put("utteranceId", utteranceId);
                res.put("voiceName", selectedVoice != null ? selectedVoice.getName() : "");
                res.put("offlineVoice", selectedVoice != null && isVoiceInstalledOffline(selectedVoice));
                call.resolve(res);
            } catch (Exception e) {
                call.reject("Android TTS speak error: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        if (tts != null) {
            try {
                tts.stop();
            } catch (Exception ignored) {}
        }
        JSObject res = new JSObject();
        res.put("ok", true);
        call.resolve(res);
    }

    @PluginMethod
    public void pause(PluginCall call) {
        // Android TextToSpeech does not expose a native mid-utterance pause API;
        // stop the active utterance cleanly and report sentence-queue pause support honestly.
        if (tts != null) {
            try {
                tts.stop();
            } catch (Exception ignored) {}
        }
        JSObject res = new JSObject();
        res.put("ok", true);
        res.put("nativeMidUtterancePauseSupported", false);
        res.put("pausedViaQueue", true);
        call.resolve(res);
    }

    @Override
    protected void handleOnDestroy() {
        if (tts != null) {
            try {
                tts.stop();
                tts.shutdown();
            } catch (Exception ignored) {}
            tts = null;
        }
        initialized = false;
        super.handleOnDestroy();
    }
}
