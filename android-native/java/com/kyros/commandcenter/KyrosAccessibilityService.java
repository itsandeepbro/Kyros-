package com.kyros.commandcenter;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.content.Intent;
import android.graphics.Path;
import android.graphics.Rect;
import android.os.Build;
import android.os.Bundle;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayDeque;
import java.util.Deque;

/**
 * KYROS Android Accessibility Service
 * Provides safe, bounded in-app automation primitives for approved KYROS / Artemis tasks.
 */
public class KyrosAccessibilityService extends AccessibilityService {
    private static volatile KyrosAccessibilityService activeInstance = null;

    public static KyrosAccessibilityService getInstance() {
        return activeInstance;
    }

    public static boolean isServiceConnected() {
        return activeInstance != null;
    }

    @Override
    protected void onServiceConnected() {
        super.onServiceConnected();
        activeInstance = this;
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        // Passive event observer; actions are executed strictly on user-approved commands.
    }

    @Override
    public void onInterrupt() {
        // Nothing to release.
    }

    @Override
    public boolean onUnbind(Intent intent) {
        activeInstance = null;
        return super.onUnbind(intent);
    }

    public boolean openAppByPackage(String packageName) {
        if (packageName == null || packageName.trim().isEmpty()) return false;
        Intent launch = getPackageManager().getLaunchIntentForPackage(packageName.trim());
        if (launch == null) return false;
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        startActivity(launch);
        return true;
    }

    public JSONArray getScreenTree() {
        JSONArray nodes = new JSONArray();
        AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root == null) return nodes;

        Deque<AccessibilityNodeInfo> queue = new ArrayDeque<>();
        queue.add(root);
        int visited = 0;

        while (!queue.isEmpty() && visited < 140) {
            AccessibilityNodeInfo node = queue.poll();
            if (node == null) continue;
            visited++;

            CharSequence text = node.getText();
            CharSequence desc = node.getContentDescription();
            if (text != null || desc != null || node.isClickable()) {
                try {
                    Rect bounds = new Rect();
                    node.getBoundsInScreen(bounds);
                    JSONObject obj = new JSONObject();
                    if (text != null) obj.put("text", text.toString());
                    if (desc != null) obj.put("contentDesc", desc.toString());
                    if (node.getClassName() != null) obj.put("className", node.getClassName().toString());
                    obj.put("clickable", node.isClickable());
                    obj.put("bounds", bounds.toShortString());
                    nodes.put(obj);
                } catch (Exception ignored) {
                    // ignore malformed node
                }
            }

            for (int i = 0; i < node.getChildCount(); i++) {
                AccessibilityNodeInfo child = node.getChild(i);
                if (child != null) queue.add(child);
            }
        }
        return nodes;
    }

    public boolean clickByText(String targetText) {
        if (targetText == null || targetText.trim().isEmpty()) return false;
        AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root == null) return false;

        String needle = targetText.trim().toLowerCase();
        Deque<AccessibilityNodeInfo> queue = new ArrayDeque<>();
        queue.add(root);

        while (!queue.isEmpty()) {
            AccessibilityNodeInfo node = queue.poll();
            if (node == null) continue;
            CharSequence text = node.getText();
            if (text != null && text.toString().toLowerCase().contains(needle)) {
                if (clickNodeOrParent(node)) return true;
            }
            for (int i = 0; i < node.getChildCount(); i++) {
                AccessibilityNodeInfo child = node.getChild(i);
                if (child != null) queue.add(child);
            }
        }
        return false;
    }

    public boolean clickByContentDesc(String targetDesc) {
        if (targetDesc == null || targetDesc.trim().isEmpty()) return false;
        AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root == null) return false;

        String needle = targetDesc.trim().toLowerCase();
        Deque<AccessibilityNodeInfo> queue = new ArrayDeque<>();
        queue.add(root);

        while (!queue.isEmpty()) {
            AccessibilityNodeInfo node = queue.poll();
            if (node == null) continue;
            CharSequence desc = node.getContentDescription();
            if (desc != null && desc.toString().toLowerCase().contains(needle)) {
                if (clickNodeOrParent(node)) return true;
            }
            for (int i = 0; i < node.getChildCount(); i++) {
                AccessibilityNodeInfo child = node.getChild(i);
                if (child != null) queue.add(child);
            }
        }
        return false;
    }

    public boolean inputText(String value) {
        if (value == null) return false;
        AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root == null) return false;

        AccessibilityNodeInfo target = root.findFocus(AccessibilityNodeInfo.FOCUS_INPUT);
        if (target == null) {
            Deque<AccessibilityNodeInfo> queue = new ArrayDeque<>();
            queue.add(root);
            while (!queue.isEmpty()) {
                AccessibilityNodeInfo node = queue.poll();
                if (node == null) continue;
                if (node.isEditable()) {
                    target = node;
                    break;
                }
                for (int i = 0; i < node.getChildCount(); i++) {
                    AccessibilityNodeInfo child = node.getChild(i);
                    if (child != null) queue.add(child);
                }
            }
        }
        if (target == null) return false;

        Bundle args = new Bundle();
        args.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, value);
        return target.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args);
    }

    public boolean performScroll(String direction) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N) return false;
        Path path = new Path();
        String dir = direction == null ? "down" : direction.toLowerCase();
        switch (dir) {
            case "up":
                path.moveTo(540f, 500f);
                path.lineTo(540f, 1500f);
                break;
            case "left":
                path.moveTo(850f, 960f);
                path.lineTo(200f, 960f);
                break;
            case "right":
                path.moveTo(200f, 960f);
                path.lineTo(850f, 960f);
                break;
            default:
                path.moveTo(540f, 1500f);
                path.lineTo(540f, 500f);
                break;
        }
        GestureDescription.Builder builder = new GestureDescription.Builder();
        builder.addStroke(new GestureDescription.StrokeDescription(path, 0, 320));
        return dispatchGesture(builder.build(), null, null);
    }

    public boolean performNamedGlobalAction(String actionName) {
        if (actionName == null) return false;
        switch (actionName.toUpperCase()) {
            case "BACK":
                return performGlobalAction(GLOBAL_ACTION_BACK);
            case "HOME":
                return performGlobalAction(GLOBAL_ACTION_HOME);
            case "TAKE_SCREENSHOT":
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    return performGlobalAction(GLOBAL_ACTION_TAKE_SCREENSHOT);
                }
                return false;
            default:
                return false;
        }
    }

    private boolean clickNodeOrParent(AccessibilityNodeInfo node) {
        AccessibilityNodeInfo current = node;
        int depth = 0;
        while (current != null && depth < 6) {
            if (current.isClickable()) {
                return current.performAction(AccessibilityNodeInfo.ACTION_CLICK);
            }
            current = current.getParent();
            depth++;
        }
        return false;
    }
}
