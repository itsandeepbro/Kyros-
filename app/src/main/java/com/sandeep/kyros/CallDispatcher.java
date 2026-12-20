package com.sandeep.kyros;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;

import org.json.JSONObject;

import java.util.List;

/**
 * Calling and messaging engine.
 *
 * dial_contact()      -> ACTION_DIAL only (safe preview, no call placed)
 * place_call()        -> ACTION_CALL only when confirmation is enabled AND CALL_PHONE is granted
 * whatsapp_message()  -> opens a prefilled WhatsApp draft; never taps Send automatically
 * whatsapp_call()     -> opens the target chat, then hands off to KyrosAccessibilityService
 *                        only after explicit confirmation
 */
public final class CallDispatcher {
    public static final String ACTION_DIAL_CONTACT = "dial_contact";
    public static final String ACTION_PLACE_CALL = "place_call";
    public static final String ACTION_WHATSAPP_MESSAGE = "whatsapp_message";
    public static final String ACTION_WHATSAPP_CALL = "whatsapp_call";

    public static final class Result {
        public final boolean ok;
        public final boolean requiresConfirmation;
        public final String action;
        public final String message;
        public final String number;
        public final String displayName;
        public final String error;

        private Result(boolean ok, boolean requiresConfirmation, String action, String message,
                       String number, String displayName, String error) {
            this.ok = ok;
            this.requiresConfirmation = requiresConfirmation;
            this.action = action == null ? "" : action;
            this.message = message == null ? "" : message;
            this.number = number == null ? "" : number;
            this.displayName = displayName == null ? "" : displayName;
            this.error = error == null ? "" : error;
        }

        static Result ok(String action, String message, String number, String displayName) {
            return new Result(true, false, action, message, number, displayName, "");
        }

        static Result needsConfirmation(String action, String message) {
            return new Result(false, true, action, message, "", "", "Explicit confirmation required.");
        }

        static Result fail(String action, String error) {
            return new Result(false, false, action, "", "", "", error);
        }

        public JSONObject toJson() {
            JSONObject obj = new JSONObject();
            try {
                obj.put("ok", ok);
                obj.put("requires_confirmation", requiresConfirmation);
                obj.put("action", action);
                obj.put("message", message);
                obj.put("number", number);
                obj.put("display_name", displayName);
                obj.put("error", error);
            } catch (Exception ignored) {
            }
            return obj;
        }
    }

    public interface Callback {
        void onResult(Result result);
    }

    private static final Handler MAIN = new Handler(Looper.getMainLooper());

    private CallDispatcher() {
    }

    /** Opens the system dialer with the contact/number prefilled. */
    public static void dialContact(Context context, String nameOrNumber, Callback callback) {
        ContactResolver.Resolved resolved = ContactResolver.resolve(context, nameOrNumber);
        if (!resolved.resolved) {
            deliver(callback, Result.fail(ACTION_DIAL_CONTACT, resolved.error));
            return;
        }
        try {
            Intent intent = new Intent(Intent.ACTION_DIAL,
                    Uri.parse("tel:" + Uri.encode(resolved.number)));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
            String who = resolved.displayName.isEmpty() ? resolved.number : resolved.displayName + " (" + resolved.number + ")";
            deliver(callback, Result.ok(ACTION_DIAL_CONTACT,
                    "Dialer opened for " + who + ". Press the call button to place the call.",
                    resolved.number, resolved.displayName));
        } catch (Exception exc) {
            deliver(callback, Result.fail(ACTION_DIAL_CONTACT, "Could not open dialer: " + exc.getMessage()));
        }
    }

    /**
     * Places a direct call only when all three gates pass:
     * explicit user confirmation, call confirmation enabled in Kyros settings, CALL_PHONE granted.
     */
    public static void placeCall(Context context, String nameOrNumber, boolean userConfirmed, Callback callback) {
        if (!userConfirmed) {
            deliver(callback, Result.needsConfirmation(ACTION_PLACE_CALL,
                    "Place call requires explicit confirmation."));
            return;
        }
        if (!KyrosPrefs.isCallConfirmationEnabled(context)) {
            deliver(callback, Result.fail(ACTION_PLACE_CALL,
                    "Call confirmation is disabled in Kyros settings. Enable it before placing calls."));
            return;
        }
        if (context.checkSelfPermission(Manifest.permission.CALL_PHONE) != PackageManager.PERMISSION_GRANTED) {
            deliver(callback, Result.fail(ACTION_PLACE_CALL,
                    "CALL_PHONE permission is not granted. Use dial_contact or grant phone permission."));
            return;
        }
        ContactResolver.Resolved resolved = ContactResolver.resolve(context, nameOrNumber);
        if (!resolved.resolved) {
            deliver(callback, Result.fail(ACTION_PLACE_CALL, resolved.error));
            return;
        }
        try {
            Intent intent = new Intent(Intent.ACTION_CALL,
                    Uri.parse("tel:" + Uri.encode(resolved.number)));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
            String who = resolved.displayName.isEmpty() ? resolved.number : resolved.displayName + " (" + resolved.number + ")";
            deliver(callback, Result.ok(ACTION_PLACE_CALL, "Calling " + who + " now.",
                    resolved.number, resolved.displayName));
        } catch (SecurityException exc) {
            deliver(callback, Result.fail(ACTION_PLACE_CALL,
                    "CALL_PHONE permission was refused by Android: " + exc.getMessage()));
        } catch (Exception exc) {
            deliver(callback, Result.fail(ACTION_PLACE_CALL, "Could not place call: " + exc.getMessage()));
        }
    }

    /**
     * Opens a prefilled WhatsApp draft. This method intentionally never taps Send.
     * A later send tap must use confirmAndTapWhatsAppSend(true, ...).
     */
    public static void whatsappMessage(Context context, String contactOrPhone, String text,
                                       boolean userConfirmed, Callback callback) {
        if (!userConfirmed) {
            deliver(callback, Result.needsConfirmation(ACTION_WHATSAPP_MESSAGE,
                    "WhatsApp message requires explicit confirmation before opening the draft."));
            return;
        }
        if (!KyrosPrefs.isMessagingConfirmationEnabled(context)) {
            deliver(callback, Result.fail(ACTION_WHATSAPP_MESSAGE,
                    "Messaging confirmation is disabled in Kyros settings."));
            return;
        }
        String message = text == null ? "" : text.trim();
        if (message.isEmpty()) {
            deliver(callback, Result.fail(ACTION_WHATSAPP_MESSAGE, "Message text is required."));
            return;
        }
        ContactResolver.Resolved resolved = ContactResolver.resolve(context, contactOrPhone);
        if (!resolved.resolved) {
            deliver(callback, Result.fail(ACTION_WHATSAPP_MESSAGE, resolved.error));
            return;
        }
        String digits = ContactResolver.digitsOnly(resolved.number);
        if (digits.length() < 3) {
            deliver(callback, Result.fail(ACTION_WHATSAPP_MESSAGE, "A valid phone number is required for WhatsApp."));
            return;
        }
        String packageName = installedWhatsAppPackage(context);
        if (packageName.isEmpty()) {
            deliver(callback, Result.fail(ACTION_WHATSAPP_MESSAGE, "WhatsApp is not installed."));
            return;
        }
        try {
            Uri uri = Uri.parse("https://wa.me/" + digits + "?text=" + Uri.encode(message));
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            intent.setPackage(packageName);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            if (intent.resolveActivity(context.getPackageManager()) == null) {
                deliver(callback, Result.fail(ACTION_WHATSAPP_MESSAGE,
                        "WhatsApp could not open this chat link."));
                return;
            }
            context.startActivity(intent);
            String who = resolved.displayName.isEmpty() ? resolved.number : resolved.displayName;
            deliver(callback, Result.ok(ACTION_WHATSAPP_MESSAGE,
                    "WhatsApp draft opened for " + who + ". Send is not tapped automatically; "
                            + "confirm again before tapping Send.",
                    resolved.number, resolved.displayName));
        } catch (Exception exc) {
            deliver(callback, Result.fail(ACTION_WHATSAPP_MESSAGE,
                    "Could not open WhatsApp draft: " + exc.getMessage()));
        }
    }

    /**
     * Explicit second gate for tapping the Send button after a draft is visible.
     * Requires Accessibility permission and a true confirmation argument.
     */
    public static void confirmAndTapWhatsAppSend(Context context, boolean explicitConfirmation, Callback callback) {
        if (!explicitConfirmation) {
            deliver(callback, Result.needsConfirmation(ACTION_WHATSAPP_MESSAGE,
                    "Explicit confirmation is required before tapping WhatsApp Send."));
            return;
        }
        KyrosAccessibilityService service = KyrosAccessibilityService.getInstance();
        if (service == null || !service.isConnected()) {
            deliver(callback, Result.fail(ACTION_WHATSAPP_MESSAGE,
                    "Kyros Accessibility Service is not enabled. Tap Send manually."));
            return;
        }
        service.performClickText("Send", result -> deliver(callback,
                result.ok
                        ? Result.ok(ACTION_WHATSAPP_MESSAGE, "WhatsApp Send tapped after confirmation.", "", "")
                        : Result.fail(ACTION_WHATSAPP_MESSAGE, result.error)));
    }

    /**
     * Opens the target WhatsApp chat and then asks the AccessibilityService to tap the
     * voice/video call control. Only called after the router's confirmation gate.
     */
    public static void whatsappCall(Context context, String contactOrPhone, boolean video,
                                    boolean userConfirmed, Callback callback) {
        if (!userConfirmed) {
            deliver(callback, Result.needsConfirmation(ACTION_WHATSAPP_CALL,
                    "WhatsApp call requires explicit confirmation."));
            return;
        }
        if (!KyrosPrefs.isMessagingConfirmationEnabled(context)) {
            deliver(callback, Result.fail(ACTION_WHATSAPP_CALL,
                    "Messaging confirmation is disabled in Kyros settings."));
            return;
        }
        ContactResolver.Resolved resolved = ContactResolver.resolve(context, contactOrPhone);
        if (!resolved.resolved) {
            deliver(callback, Result.fail(ACTION_WHATSAPP_CALL, resolved.error));
            return;
        }
        String digits = ContactResolver.digitsOnly(resolved.number);
        if (digits.length() < 3) {
            deliver(callback, Result.fail(ACTION_WHATSAPP_CALL, "A valid phone number is required for WhatsApp."));
            return;
        }
        String packageName = installedWhatsAppPackage(context);
        if (packageName.isEmpty()) {
            deliver(callback, Result.fail(ACTION_WHATSAPP_CALL, "WhatsApp is not installed."));
            return;
        }
        try {
            Uri uri = Uri.parse("https://wa.me/" + digits);
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            intent.setPackage(packageName);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            if (intent.resolveActivity(context.getPackageManager()) == null) {
                deliver(callback, Result.fail(ACTION_WHATSAPP_CALL,
                        "WhatsApp could not open this chat link."));
                return;
            }
            context.startActivity(intent);
            MAIN.postDelayed(() -> {
                KyrosAccessibilityService service = KyrosAccessibilityService.getInstance();
                if (service == null || !service.isConnected()) {
                    deliver(callback, Result.fail(ACTION_WHATSAPP_CALL,
                            "WhatsApp chat opened, but Kyros Accessibility Service is not enabled."));
                    return;
                }
                service.startWhatsAppCall(video, result -> deliver(callback,
                        result.ok
                                ? Result.ok(ACTION_WHATSAPP_CALL,
                                "WhatsApp " + (video ? "video" : "voice") + " call started after confirmation.",
                                resolved.number, resolved.displayName)
                                : Result.fail(ACTION_WHATSAPP_CALL,
                                "WhatsApp chat opened, but call control failed: " + result.error)));
            }, 1300L);
        } catch (Exception exc) {
            deliver(callback, Result.fail(ACTION_WHATSAPP_CALL,
                    "Could not open WhatsApp call: " + exc.getMessage()));
        }
    }

    private static String installedWhatsAppPackage(Context context) {
        try {
            PackageManager pm = context.getPackageManager();
            List<ResolveInfo> normal = pm.queryIntentActivities(
                    new Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/")), 0);
            for (ResolveInfo info : normal) {
                if (info.activityInfo != null && "com.whatsapp".equals(info.activityInfo.packageName)) {
                    return "com.whatsapp";
                }
            }
            if (pm.getPackageInfo("com.whatsapp", 0) != null) {
                return "com.whatsapp";
            }
            if (pm.getPackageInfo("com.whatsapp.w4b", 0) != null) {
                return "com.whatsapp.w4b";
            }
        } catch (Exception ignored) {
        }
        return "";
    }

    private static void deliver(Callback callback, Result result) {
        if (callback == null) {
            return;
        }
        if (Looper.myLooper() == Looper.getMainLooper()) {
            callback.onResult(result);
        } else {
            MAIN.post(() -> callback.onResult(result));
        }
    }
}
