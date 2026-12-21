package com.sandeep.kyros;

import android.content.Context;
import android.content.SharedPreferences;

/** Shared preferences for hybrid provider routing, confirmation gates, and backend endpoints. */
public final class KyrosPrefs {
    public static final String PREFS_NAME = "kyros_native_prefs";

    public static final String KEY_PROVIDER_MODE = "provider_mode"; // auto | manual
    public static final String KEY_PREFERRED_PROVIDER = "preferred_provider"; // online | offline
    public static final String KEY_GEMINI_API_KEY = "gemini_api_key";
    public static final String KEY_GEMINI_MODEL = "gemini_model";
    public static final String KEY_GEMINI_ENDPOINT = "gemini_endpoint";
    public static final String KEY_OFFLINE_ENDPOINT = "offline_endpoint";
    public static final String KEY_OFFLINE_TUNNEL_URL = "offline_tunnel_url";
    public static final String KEY_OFFLINE_MODEL = "offline_model";
    public static final String KEY_OFFLINE_API_KEY = "offline_api_key";
    public static final String KEY_BACKEND_URL = "kyros_backend_url";
    public static final String KEY_CALL_CONFIRMATION_ENABLED = "call_confirmation_enabled";
    public static final String KEY_MESSAGING_CONFIRMATION_ENABLED = "messaging_confirmation_enabled";
    public static final String KEY_RECENT_HISTORY_LIMIT = "recent_history_limit";

    public static final String MODE_AUTO = "auto";
    public static final String MODE_MANUAL = "manual";
    public static final String PROVIDER_ONLINE = "online";
    public static final String PROVIDER_OFFLINE = "offline";
    public static final String DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
    public static final String DEFAULT_GEMINI_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models/";
    public static final String DEFAULT_OFFLINE_ENDPOINT = "http://127.0.0.1:8080/v1/chat/completions";
    public static final String DEFAULT_OFFLINE_MODEL = "lfm2.5-230m";
    public static final String DEFAULT_BACKEND_URL = "http://127.0.0.1:8765";

    private KyrosPrefs() {
    }

    private static SharedPreferences prefs(Context context) {
        return context.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    public static String getProviderMode(Context context) {
        return prefs(context).getString(KEY_PROVIDER_MODE, MODE_AUTO);
    }

    public static void setProviderMode(Context context, String mode) {
        String clean = MODE_MANUAL.equalsIgnoreCase(mode) ? MODE_MANUAL : MODE_AUTO;
        prefs(context).edit().putString(KEY_PROVIDER_MODE, clean).apply();
    }

    public static String getPreferredProvider(Context context) {
        return prefs(context).getString(KEY_PREFERRED_PROVIDER, PROVIDER_ONLINE);
    }

    public static void setPreferredProvider(Context context, String provider) {
        String clean = PROVIDER_OFFLINE.equalsIgnoreCase(provider) ? PROVIDER_OFFLINE : PROVIDER_ONLINE;
        prefs(context).edit().putString(KEY_PREFERRED_PROVIDER, clean).apply();
    }

    public static String getGeminiApiKey(Context context) {
        return prefs(context).getString(KEY_GEMINI_API_KEY, "");
    }

    public static void setGeminiApiKey(Context context, String key) {
        prefs(context).edit().putString(KEY_GEMINI_API_KEY, key == null ? "" : key.trim()).apply();
    }

    public static String getGeminiModel(Context context) {
        String value = prefs(context).getString(KEY_GEMINI_MODEL, DEFAULT_GEMINI_MODEL);
        return value == null || value.trim().isEmpty() ? DEFAULT_GEMINI_MODEL : value.trim();
    }

    public static void setGeminiModel(Context context, String model) {
        prefs(context).edit().putString(KEY_GEMINI_MODEL, model == null ? "" : model.trim()).apply();
    }

    public static String getGeminiEndpoint(Context context) {
        String value = prefs(context).getString(KEY_GEMINI_ENDPOINT, DEFAULT_GEMINI_ENDPOINT);
        return value == null || value.trim().isEmpty() ? DEFAULT_GEMINI_ENDPOINT : value.trim();
    }

    public static void setGeminiEndpoint(Context context, String endpoint) {
        prefs(context).edit().putString(KEY_GEMINI_ENDPOINT, endpoint == null ? "" : endpoint.trim()).apply();
    }

    public static String getOfflineEndpoint(Context context) {
        String value = prefs(context).getString(KEY_OFFLINE_ENDPOINT, DEFAULT_OFFLINE_ENDPOINT);
        return value == null || value.trim().isEmpty() ? DEFAULT_OFFLINE_ENDPOINT : value.trim();
    }

    public static void setOfflineEndpoint(Context context, String endpoint) {
        prefs(context).edit().putString(KEY_OFFLINE_ENDPOINT, endpoint == null ? "" : endpoint.trim()).apply();
    }

    public static String getOfflineTunnelUrl(Context context) {
        return prefs(context).getString(KEY_OFFLINE_TUNNEL_URL, "");
    }

    public static void setOfflineTunnelUrl(Context context, String url) {
        prefs(context).edit().putString(KEY_OFFLINE_TUNNEL_URL, url == null ? "" : url.trim()).apply();
    }

    public static String getOfflineModel(Context context) {
        String value = prefs(context).getString(KEY_OFFLINE_MODEL, DEFAULT_OFFLINE_MODEL);
        return value == null || value.trim().isEmpty() ? DEFAULT_OFFLINE_MODEL : value.trim();
    }

    public static void setOfflineModel(Context context, String model) {
        prefs(context).edit().putString(KEY_OFFLINE_MODEL, model == null ? "" : model.trim()).apply();
    }

    public static String getOfflineApiKey(Context context) {
        return prefs(context).getString(KEY_OFFLINE_API_KEY, "");
    }

    public static void setOfflineApiKey(Context context, String key) {
        prefs(context).edit().putString(KEY_OFFLINE_API_KEY, key == null ? "" : key.trim()).apply();
    }

    public static String getBackendUrl(Context context) {
        String value = prefs(context).getString(KEY_BACKEND_URL, DEFAULT_BACKEND_URL);
        return value == null || value.trim().isEmpty() ? DEFAULT_BACKEND_URL : value.trim();
    }

    public static void setBackendUrl(Context context, String url) {
        prefs(context).edit().putString(KEY_BACKEND_URL, url == null ? "" : url.trim()).apply();
    }

    public static boolean isCallConfirmationEnabled(Context context) {
        return prefs(context).getBoolean(KEY_CALL_CONFIRMATION_ENABLED, true);
    }

    public static void setCallConfirmationEnabled(Context context, boolean enabled) {
        prefs(context).edit().putBoolean(KEY_CALL_CONFIRMATION_ENABLED, enabled).apply();
    }

    public static boolean isMessagingConfirmationEnabled(Context context) {
        return prefs(context).getBoolean(KEY_MESSAGING_CONFIRMATION_ENABLED, true);
    }

    public static void setMessagingConfirmationEnabled(Context context, boolean enabled) {
        prefs(context).edit().putBoolean(KEY_MESSAGING_CONFIRMATION_ENABLED, enabled).apply();
    }

    public static int getRecentHistoryLimit(Context context) {
        return Math.max(0, Math.min(20, prefs(context).getInt(KEY_RECENT_HISTORY_LIMIT, 8)));
    }
}
