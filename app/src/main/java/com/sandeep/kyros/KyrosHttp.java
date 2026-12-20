package com.sandeep.kyros;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Map;

/** Small dependency-free HTTP helper used by the native providers, overlay, and wake bridge. */
public final class KyrosHttp {
    public static final class Response {
        public final int code;
        public final String body;
        public final boolean ok;

        Response(int code, String body) {
            this.code = code;
            this.body = body == null ? "" : body;
            this.ok = code >= 200 && code < 300;
        }

        public JSONObject json() {
            try {
                return new JSONObject(body);
            } catch (Exception ignored) {
                return new JSONObject();
            }
        }

        public String errorMessage(String fallback) {
            JSONObject obj = json();
            String err = obj.optString("error", "");
            if (err.isEmpty()) {
                JSONObject error = obj.optJSONObject("error");
                if (error != null) {
                    err = error.optString("message", "");
                }
            }
            if (err.isEmpty()) {
                err = body.length() > 300 ? body.substring(0, 300) : body;
            }
            return err.isEmpty() ? fallback : err;
        }
    }

    private KyrosHttp() {
    }

    public static Response get(String url, Map<String, String> headers, int connectTimeoutMs, int readTimeoutMs) {
        return request("GET", url, null, headers, connectTimeoutMs, readTimeoutMs);
    }

    public static Response postJson(String url, JSONObject body, Map<String, String> headers,
                                    int connectTimeoutMs, int readTimeoutMs) {
        return request("POST", url, body == null ? "{}" : body.toString(), headers, connectTimeoutMs, readTimeoutMs);
    }

    public static Response postJson(String url, String rawBody, Map<String, String> headers,
                                    int connectTimeoutMs, int readTimeoutMs) {
        return request("POST", url, rawBody == null ? "{}" : rawBody, headers, connectTimeoutMs, readTimeoutMs);
    }

    private static Response request(String method, String urlString, String body,
                                    Map<String, String> headers, int connectTimeoutMs, int readTimeoutMs) {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(urlString);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod(method);
            conn.setConnectTimeout(connectTimeoutMs);
            conn.setReadTimeout(readTimeoutMs);
            conn.setUseCaches(false);
            conn.setRequestProperty("Accept", "application/json");
            if (headers != null) {
                for (Map.Entry<String, String> entry : headers.entrySet()) {
                    if (entry.getKey() != null && entry.getValue() != null) {
                        conn.setRequestProperty(entry.getKey(), entry.getValue());
                    }
                }
            }
            if ("POST".equals(method)) {
                conn.setDoOutput(true);
                byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
                conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                conn.setFixedLengthStreamingMode(bytes.length);
                try (OutputStream os = conn.getOutputStream()) {
                    os.write(bytes);
                    os.flush();
                }
            }
            int code = conn.getResponseCode();
            InputStream stream = code >= 400 ? conn.getErrorStream() : conn.getInputStream();
            String responseBody = readStream(stream);
            return new Response(code, responseBody);
        } catch (Exception exc) {
            return new Response(0, "{\"error\":" + JSONObject.quote(
                    exc.getMessage() == null ? exc.getClass().getSimpleName() : exc.getMessage()) + "}");
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    private static String readStream(InputStream stream) {
        if (stream == null) {
            return "";
        }
        StringBuilder out = new StringBuilder();
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8))) {
            char[] buf = new char[2048];
            int n;
            while ((n = reader.read(buf)) >= 0) {
                out.append(buf, 0, n);
            }
        } catch (Exception ignored) {
        }
        return out.toString();
    }

    public static void postAsync(final String url, final JSONObject body, final Map<String, String> headers) {
        Thread thread = new Thread(() -> {
            try {
                postJson(url, body, headers, 1500, 1500);
            } catch (Exception ignored) {
            }
        }, "kyros-http-async");
        thread.setDaemon(true);
        thread.start();
    }
}
