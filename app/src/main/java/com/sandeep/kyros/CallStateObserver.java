package com.sandeep.kyros;

import android.Manifest;
import android.annotation.TargetApi;
import android.content.Context;
import android.content.pm.PackageManager;
import android.media.AudioManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.telephony.PhoneStateListener;
import android.telephony.TelephonyCallback;
import android.telephony.TelephonyManager;

/**
 * Observes ringing/active calls using TelephonyManager call-state callbacks and
 * AudioManager mode polling (MODE_IN_CALL / MODE_RINGTONE only; MODE_IN_COMMUNICATION
 * is intentionally ignored so WebView/audio apps do not mute shake or wake).
 */
public class CallStateObserver {
    public interface Listener {
        void onCallStateChanged(boolean inCall);
    }

    private static final long AUDIO_POLL_MS = 400L;

    private final Context context;
    private final Listener listener;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private TelephonyManager telephonyManager;
    private AudioManager audioManager;
    private int telephonyState = TelephonyManager.CALL_STATE_IDLE;
    private Object telephonyCallback;
    private PhoneStateListener phoneStateListener;
    private boolean started = false;
    private Boolean lastReported = null;
    private ActivityGuardObserver activityGuardObserver;

    private final Runnable pollRunnable = new Runnable() {
        @Override
        public void run() {
            if (!started) {
                return;
            }
            evaluate();
            mainHandler.postDelayed(this, AUDIO_POLL_MS);
        }
    };

    public CallStateObserver(Context context, Listener listener) {
        this.context = context.getApplicationContext();
        this.listener = listener;
    }

    /** Wire the presence guard so telephony transitions update call guard state directly. */
    public void setActivityGuardObserver(ActivityGuardObserver observer) {
        activityGuardObserver = observer;
        if (observer != null) {
            observer.updateCallState(isInCall());
        }
    }

    public void start() {
        if (started) {
            return;
        }
        started = true;
        try {
            telephonyManager = (TelephonyManager) context.getSystemService(Context.TELEPHONY_SERVICE);
            audioManager = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
        } catch (Exception ignored) {
        }
        boolean hasPhonePermission = context.checkSelfPermission(Manifest.permission.READ_PHONE_STATE)
                == PackageManager.PERMISSION_GRANTED;
        if (hasPhonePermission && telephonyManager != null) {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    registerModernTelephonyCallback();
                } else {
                    registerLegacyPhoneStateListener();
                }
            } catch (Exception ignored) {
            }
        }
        mainHandler.post(pollRunnable);
    }

    @TargetApi(Build.VERSION_CODES.S)
    private void registerModernTelephonyCallback() {
        CallStateCallback callback = new CallStateCallback(this);
        telephonyCallback = callback;
        telephonyManager.registerTelephonyCallback(mainHandler::post, callback);
    }

    @SuppressWarnings("deprecation")
    private void registerLegacyPhoneStateListener() {
        phoneStateListener = new PhoneStateListener() {
            @Override
            public void onCallStateChanged(int state, String phoneNumber) {
                handleTelephonyState(state);
            }
        };
        telephonyManager.listen(phoneStateListener, PhoneStateListener.LISTEN_CALL_STATE);
    }

    @TargetApi(Build.VERSION_CODES.S)
    private static final class CallStateCallback extends TelephonyCallback
            implements TelephonyCallback.CallStateListener {
        private final CallStateObserver owner;

        CallStateCallback(CallStateObserver owner) {
            this.owner = owner;
        }

        @Override
        public void onCallStateChanged(int state) {
            owner.handleTelephonyState(state);
        }
    }

    void handleTelephonyState(int state) {
        telephonyState = state;
        mainHandler.post(this::evaluate);
    }

    private void evaluate() {
        boolean inCall = telephonyState == TelephonyManager.CALL_STATE_RINGING
                || telephonyState == TelephonyManager.CALL_STATE_OFFHOOK;
        if (telephonyManager != null) {
            try {
                if (context.checkSelfPermission(Manifest.permission.READ_PHONE_STATE)
                        == PackageManager.PERMISSION_GRANTED) {
                    int state = telephonyManager.getCallState();
                    if (state == TelephonyManager.CALL_STATE_RINGING
                            || state == TelephonyManager.CALL_STATE_OFFHOOK) {
                        inCall = true;
                    }
                }
            } catch (Exception ignored) {
            }
        }
        if (audioManager != null) {
            try {
                int mode = audioManager.getMode();
                if (mode == AudioManager.MODE_IN_CALL
                        || mode == AudioManager.MODE_RINGTONE) {
                    inCall = true;
                }
            } catch (Exception ignored) {
            }
        }
        if (lastReported == null || lastReported != inCall) {
            lastReported = inCall;
            if (activityGuardObserver != null) {
                activityGuardObserver.updateCallState(inCall);
            }
            if (listener != null) {
                listener.onCallStateChanged(inCall);
            }
        }
    }

    public boolean isInCall() {
        return lastReported != null && lastReported;
    }

    public void stop() {
        started = false;
        mainHandler.removeCallbacks(pollRunnable);
        try {
            if (telephonyManager != null && telephonyCallback != null
                    && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                unregisterModernTelephonyCallback();
            }
            if (telephonyManager != null && phoneStateListener != null) {
                //noinspection deprecation
                telephonyManager.listen(phoneStateListener, PhoneStateListener.LISTEN_NONE);
            }
        } catch (Exception ignored) {
        }
        telephonyCallback = null;
        phoneStateListener = null;
    }

    @TargetApi(Build.VERSION_CODES.S)
    private void unregisterModernTelephonyCallback() {
        if (telephonyCallback instanceof TelephonyCallback) {
            telephonyManager.unregisterTelephonyCallback((TelephonyCallback) telephonyCallback);
        }
    }
}
