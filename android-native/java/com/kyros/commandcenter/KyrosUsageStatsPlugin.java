package com.kyros.commandcenter;

import android.app.AppOpsManager;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStats;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Process;
import android.provider.Settings;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Legitimate Android UsageStatsManager Capacitor Plugin for KYROS Digital Habits & Focus Intelligence.
 *
 * Privacy guarantees:
 * - Strictly requires user-granted Android Usage Access (PACKAGE_USAGE_STATS via System Settings).
 * - Reads ONLY foreground app package duration and event timestamps within requested day range.
 * - Never reads messages, notifications, passwords, browser history, or video/media content.
 */
@CapacitorPlugin(name = "KyrosUsageStats")
public class KyrosUsageStatsPlugin extends Plugin {

    private boolean hasUsageStatsPermission(Context context) {
        try {
            AppOpsManager appOps = (AppOpsManager) context.getSystemService(Context.APP_OPS_SERVICE);
            if (appOps == null) return false;
            int mode;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                mode = appOps.unsafeCheckOpNoThrow(
                        AppOpsManager.OPSTR_GET_USAGE_STATS,
                        Process.myUid(),
                        context.getPackageName()
                );
            } else {
                mode = appOps.checkOpNoThrow(
                        AppOpsManager.OPSTR_GET_USAGE_STATS,
                        Process.myUid(),
                        context.getPackageName()
                );
            }
            return mode == AppOpsManager.MODE_ALLOWED;
        } catch (Exception ex) {
            return false;
        }
    }

    @PluginMethod
    public void checkUsagePermission(PluginCall call) {
        Context context = getContext();
        JSObject ret = new JSObject();
        ret.put("granted", hasUsageStatsPermission(context));
        ret.put("sdkInt", Build.VERSION.SDK_INT);
        ret.put("supported", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void openUsageAccessSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("opened", true);
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Unable to open Android Usage Access Settings: " + ex.getMessage());
        }
    }

    private static class TimeWindow {
        int startMin;
        int endMin;

        TimeWindow(int startMin, int endMin) {
            this.startMin = startMin;
            this.endMin = endMin;
        }
    }

    private int parseHhMm(String hhmm) {
        if (hhmm == null || !hhmm.contains(":")) return -1;
        try {
            String[] parts = hhmm.split(":");
            return Integer.parseInt(parts[0]) * 60 + Integer.parseInt(parts[1]);
        } catch (Exception e) {
            return -1;
        }
    }

    private long computeOverlapMs(long startMs, long endMs, List<TimeWindow> windows) {
        if (windows.isEmpty() || endMs <= startMs) return 0L;
        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(startMs);
        cal.set(Calendar.HOUR_OF_DAY, 0);
        cal.set(Calendar.MINUTE, 0);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        long dayStart = cal.getTimeInMillis();

        long overlap = 0L;
        for (TimeWindow w : windows) {
            long winStart = dayStart + (long) w.startMin * 60_000L;
            long winEnd = dayStart + (long) w.endMin * 60_000L;
            long s = Math.max(startMs, winStart);
            long e = Math.min(endMs, winEnd);
            if (e > s) {
                overlap += (e - s);
            }
        }
        return overlap;
    }

    private String resolveAppLabel(PackageManager pm, String packageName) {
        try {
            ApplicationInfo info = pm.getApplicationInfo(packageName, 0);
            CharSequence label = pm.getApplicationLabel(info);
            return label != null ? label.toString() : packageName;
        } catch (Exception e) {
            return packageName;
        }
    }

    @PluginMethod
    public void getUsageSummary(PluginCall call) {
        Context context = getContext();
        if (!hasUsageStatsPermission(context)) {
            JSObject denied = new JSObject();
            denied.put("granted", false);
            denied.put("syncedAt", System.currentTimeMillis());
            denied.put("dailySummaries", new JSArray());
            call.resolve(denied);
            return;
        }

        int days = Math.max(1, Math.min(30, call.getInt("days", 7)));
        List<TimeWindow> studyWindows = new ArrayList<>();
        JSArray rawWindows = call.getArray("studyWindows");
        if (rawWindows != null) {
            for (int i = 0; i < rawWindows.length(); i++) {
                try {
                    JSONObject obj = rawWindows.getJSONObject(i);
                    int s = parseHhMm(obj.optString("startTime", ""));
                    int e = parseHhMm(obj.optString("endTime", ""));
                    if (s >= 0 && e > s) {
                        studyWindows.add(new TimeWindow(s, e));
                    }
                } catch (Exception ignored) {
                }
            }
        }

        UsageStatsManager usm = (UsageStatsManager) context.getSystemService(Context.USAGE_STATS_SERVICE);
        if (usm == null) {
            call.reject("UsageStatsManager is unavailable on this device.");
            return;
        }

        PackageManager pm = context.getPackageManager();
        SimpleDateFormat dateFmt = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
        JSArray summaries = new JSArray();
        long now = System.currentTimeMillis();

        for (int offset = days - 1; offset >= 0; offset--) {
            Calendar dayStartCal = Calendar.getInstance();
            dayStartCal.setTimeInMillis(now);
            dayStartCal.add(Calendar.DAY_OF_YEAR, -offset);
            dayStartCal.set(Calendar.HOUR_OF_DAY, 0);
            dayStartCal.set(Calendar.MINUTE, 0);
            dayStartCal.set(Calendar.SECOND, 0);
            dayStartCal.set(Calendar.MILLISECOND, 0);
            long startMs = dayStartCal.getTimeInMillis();
            long endMs = (offset == 0) ? now : (startMs + 24L * 60L * 60L * 1000L - 1L);

            Map<String, Long> foregroundByPkg = new HashMap<>();
            Map<String, Long> overlapByPkg = new HashMap<>();
            Map<String, Integer> launchesByPkg = new HashMap<>();

            // Use UsageEvents for accurate foreground sessions and study-window overlap
            UsageEvents events = usm.queryEvents(startMs, endMs);
            Map<String, Long> activeStart = new HashMap<>();
            UsageEvents.Event ev = new UsageEvents.Event();
            while (events != null && events.hasNextEvent()) {
                events.getNextEvent(ev);
                String pkg = ev.getPackageName();
                if (pkg == null) continue;
                int type = ev.getEventType();
                if (type == UsageEvents.Event.ACTIVITY_RESUMED || type == UsageEvents.Event.MOVE_TO_FOREGROUND) {
                    activeStart.put(pkg, ev.getTimeStamp());
                    launchesByPkg.put(pkg, launchesByPkg.getOrDefault(pkg, 0) + 1);
                } else if (type == UsageEvents.Event.ACTIVITY_PAUSED || type == UsageEvents.Event.MOVE_TO_BACKGROUND) {
                    Long started = activeStart.remove(pkg);
                    if (started != null && ev.getTimeStamp() > started) {
                        long dur = ev.getTimeStamp() - started;
                        foregroundByPkg.put(pkg, foregroundByPkg.getOrDefault(pkg, 0L) + dur);
                        long ov = computeOverlapMs(started, ev.getTimeStamp(), studyWindows);
                        if (ov > 0) {
                            overlapByPkg.put(pkg, overlapByPkg.getOrDefault(pkg, 0L) + ov);
                        }
                    }
                }
            }

            // Fallback to queryUsageStats if UsageEvents returned empty for older intervals
            if (foregroundByPkg.isEmpty()) {
                List<UsageStats> stats = usm.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, startMs, endMs);
                if (stats != null) {
                    for (UsageStats st : stats) {
                        long fg = st.getTotalTimeInForeground();
                        if (fg >= 60_000L) {
                            String pkg = st.getPackageName();
                            foregroundByPkg.put(pkg, foregroundByPkg.getOrDefault(pkg, 0L) + fg);
                        }
                    }
                }
            }

            JSArray appsArr = new JSArray();
            int dayTotalMin = 0;
            int dayOverlapMin = 0;

            for (Map.Entry<String, Long> entry : foregroundByPkg.entrySet()) {
                int mins = (int) Math.round(entry.getValue() / 60_000.0);
                if (mins < 1) continue;
                String pkg = entry.getKey();
                int ovMins = (int) Math.round(overlapByPkg.getOrDefault(pkg, 0L) / 60_000.0);
                dayTotalMin += mins;
                dayOverlapMin += ovMins;

                JSObject appObj = new JSObject();
                appObj.put("packageName", pkg);
                appObj.put("appName", resolveAppLabel(pm, pkg));
                appObj.put("foregroundMinutes", mins);
                appObj.put("studyWindowOverlapMinutes", ovMins);
                appObj.put("launchCount", launchesByPkg.getOrDefault(pkg, 0));
                appsArr.put(appObj);
            }

            JSObject dayObj = new JSObject();
            dayObj.put("date", dateFmt.format(new Date(startMs)));
            dayObj.put("totalForegroundMinutes", dayTotalMin);
            dayObj.put("studyWindowOverlapMinutes", dayOverlapMin);
            dayObj.put("apps", appsArr);
            summaries.put(dayObj);
        }

        JSObject ret = new JSObject();
        ret.put("granted", true);
        ret.put("syncedAt", System.currentTimeMillis());
        ret.put("dailySummaries", summaries);
        call.resolve(ret);
    }
}
