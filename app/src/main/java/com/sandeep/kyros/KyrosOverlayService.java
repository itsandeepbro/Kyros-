package com.sandeep.kyros;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.TextView;

/**
 * Foreground overlay service providing:
 * 1) Draggable small "Stop touching screen" pill with Hold-to-Open Chat.
 * 2) Non-blocking Blue Neon Screen Border (#20C8F5) on ACTION_NEON_BORDER wake.
 */
public class KyrosOverlayService extends Service {
    public static final String ACTION_NEON_BORDER = "com.sandeep.kyros.ACTION_NEON_BORDER";
    private static final String CHANNEL_ID = "kyros_overlay_channel";
    private static final int NOTIF_ID = 4101;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final Runnable hideBorderRunnable = this::hideNeonBorder;
    private WindowManager windowManager;
    private View pillView;
    private View neonBorderView;
    private boolean smallStopTouchMode = false;

    @Override
    public void onCreate() {
        super.onCreate();
        startForeground(NOTIF_ID, buildNotification());
        windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);
        if (Settings.canDrawOverlays(this)) {
            showPill();
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_NEON_BORDER.equals(intent.getAction())) {
            showNeonBorder(4000L);
        }
        return START_STICKY;
    }

    private Notification buildNotification() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(
                    CHANNEL_ID, "Kyros Overlay", NotificationManager.IMPORTANCE_LOW);
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) nm.createNotificationChannel(ch);
        }
        Intent open = new Intent(this, KyrosPopupActivity.class);
        PendingIntent pi = PendingIntent.getActivity(
                this, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);

        Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, CHANNEL_ID)
                : new Notification.Builder(this);
        return b.setContentTitle("Kyros HUD Active")
                .setContentText("Hold floating pill for Chat • Tap to toggle hands-free")
                .setSmallIcon(android.R.drawable.ic_btn_speak_now)
                .setContentIntent(pi)
                .setOngoing(true)
                .build();
    }

    private void showNeonBorder(long durationMs) {
        if (!Settings.canDrawOverlays(this) || windowManager == null) return;
        mainHandler.post(() -> {
            if (neonBorderView == null) {
                FrameLayout border = new FrameLayout(this);
                GradientDrawable gd = new GradientDrawable();
                gd.setColor(Color.TRANSPARENT);
                gd.setStroke(8, Color.parseColor("#20C8F5"));
                gd.setCornerRadius(32f);
                border.setBackground(gd);

                int type = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                        ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                        : WindowManager.LayoutParams.TYPE_PHONE;
                WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                        WindowManager.LayoutParams.MATCH_PARENT,
                        WindowManager.LayoutParams.MATCH_PARENT,
                        type,
                        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                                | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
                                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                        PixelFormat.TRANSLUCENT
                );
                neonBorderView = border;
                try {
                    windowManager.addView(neonBorderView, lp);
                } catch (Exception ignored) {
                    neonBorderView = null;
                }
            }
            mainHandler.removeCallbacks(hideBorderRunnable);
            mainHandler.postDelayed(hideBorderRunnable, durationMs);
        });
    }

    private void hideNeonBorder() {
        if (windowManager != null && neonBorderView != null) {
            try {
                windowManager.removeView(neonBorderView);
            } catch (Exception ignored) {}
            neonBorderView = null;
        }
    }

    private void showPill() {
        if (windowManager == null || pillView != null) return;

        final TextView pill = new TextView(this);
        pill.setText("◉ KYROS");
        pill.setTextColor(Color.parseColor("#20C8F5"));
        pill.setTextSize(12f);
        pill.setPadding(30, 16, 30, 16);

        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.argb(228, 13, 27, 45));
        bg.setCornerRadius(999f);
        bg.setStroke(3, Color.parseColor("#20C8F5"));
        pill.setBackground(bg);

        int type = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                : WindowManager.LayoutParams.TYPE_PHONE;

        final WindowManager.LayoutParams params = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.WRAP_CONTENT,
                type,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
                PixelFormat.TRANSLUCENT
        );
        params.gravity = Gravity.BOTTOM | Gravity.END;
        params.x = 28;
        params.y = 140;

        final Runnable holdAction = () -> {
            Intent popup = new Intent(KyrosOverlayService.this, KyrosPopupActivity.class);
            popup.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            popup.putExtra("wake", true);
            popup.putExtra("mode", "big");
            startActivity(popup);
        };

        pill.setOnTouchListener(new View.OnTouchListener() {
            private int initX, initY;
            private float downX, downY;
            private boolean moved;
            private boolean longTriggered;
            private final Runnable triggerHold = () -> {
                if (!moved) {
                    longTriggered = true;
                    holdAction.run();
                }
            };

            @Override
            public boolean onTouch(View v, MotionEvent event) {
                switch (event.getAction()) {
                    case MotionEvent.ACTION_DOWN:
                        initX = params.x;
                        initY = params.y;
                        downX = event.getRawX();
                        downY = event.getRawY();
                        moved = false;
                        longTriggered = false;
                        mainHandler.postDelayed(triggerHold, 420L);
                        return true;
                    case MotionEvent.ACTION_MOVE:
                        int dx = (int) (downX - event.getRawX());
                        int dy = (int) (downY - event.getRawY());
                        if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
                            moved = true;
                            mainHandler.removeCallbacks(triggerHold);
                        }
                        params.x = initX + dx;
                        params.y = initY + dy;
                        windowManager.updateViewLayout(pill, params);
                        return true;
                    case MotionEvent.ACTION_UP:
                    case MotionEvent.ACTION_CANCEL:
                        mainHandler.removeCallbacks(triggerHold);
                        if (!moved && !longTriggered) {
                            smallStopTouchMode = !smallStopTouchMode;
                            pill.setText(smallStopTouchMode ? "✋ Stop touching screen" : "◉ KYROS");
                            if (!smallStopTouchMode) {
                                Intent popup = new Intent(KyrosOverlayService.this, KyrosPopupActivity.class);
                                popup.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                                popup.putExtra("wake", true);
                                startActivity(popup);
                            }
                        }
                        return true;
                }
                return false;
            }
        });

        pillView = pill;
        windowManager.addView(pillView, params);
    }

    @Override
    public void onDestroy() {
        hideNeonBorder();
        if (windowManager != null && pillView != null) {
            try {
                windowManager.removeView(pillView);
            } catch (Exception ignored) {}
            pillView = null;
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
