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
import android.os.IBinder;
import android.provider.Settings;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.TextView;

/**
 * Foreground overlay service providing a compact draggable Midnight Glass pill
 * over other apps when SYSTEM_ALERT_WINDOW is granted.
 */
public class KyrosOverlayService extends Service {
    private static final String CHANNEL_ID = "kyros_overlay_channel";
    private static final int NOTIF_ID = 4101;
    private WindowManager windowManager;
    private View pillView;

    @Override
    public void onCreate() {
        super.onCreate();
        startForeground(NOTIF_ID, buildNotification());
        if (Settings.canDrawOverlays(this)) {
            showPill();
        }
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
                .setContentText("Tap to open Kyros floating card")
                .setSmallIcon(android.R.drawable.ic_btn_speak_now)
                .setContentIntent(pi)
                .setOngoing(true)
                .build();
    }

    private void showPill() {
        windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);
        if (windowManager == null || pillView != null) return;

        TextView pill = new TextView(this);
        pill.setText("◉ KYROS");
        pill.setTextColor(Color.parseColor("#20C8F5"));
        pill.setTextSize(12f);
        pill.setPadding(30, 16, 30, 16);

        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.argb(225, 13, 27, 45));
        bg.setCornerRadius(999f);
        bg.setStroke(2, Color.parseColor("#20C8F5"));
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

        pill.setOnTouchListener(new View.OnTouchListener() {
            private int initX, initY;
            private float downX, downY;
            private boolean moved;

            @Override
            public boolean onTouch(View v, MotionEvent event) {
                switch (event.getAction()) {
                    case MotionEvent.ACTION_DOWN:
                        initX = params.x;
                        initY = params.y;
                        downX = event.getRawX();
                        downY = event.getRawY();
                        moved = false;
                        return true;
                    case MotionEvent.ACTION_MOVE:
                        int dx = (int) (downX - event.getRawX());
                        int dy = (int) (downY - event.getRawY());
                        if (Math.abs(dx) > 8 || Math.abs(dy) > 8) moved = true;
                        params.x = initX + dx;
                        params.y = initY + dy;
                        windowManager.updateViewLayout(pill, params);
                        return true;
                    case MotionEvent.ACTION_UP:
                        if (!moved) {
                            Intent popup = new Intent(KyrosOverlayService.this, KyrosPopupActivity.class);
                            popup.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                            popup.putExtra("wake", true);
                            startActivity(popup);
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
