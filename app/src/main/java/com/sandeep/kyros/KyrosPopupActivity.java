package com.sandeep.kyros;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

/**
 * Compact / Big / Small Hands-Free floating Midnight Glass card over active apps.
 * Supports HTML & 3D Mode at http://127.0.0.1:8765/mini.
 */
public class KyrosPopupActivity extends Activity {
    private static final String BASE_POPUP_URL = "http://127.0.0.1:8765/mini";
    private FrameLayout scrim;
    private WebView webView;
    private FrameLayout card;
    private DisplayMetrics dm;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (getWindow() != null) {
            getWindow().setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
        }
        dm = getResources().getDisplayMetrics();

        scrim = new FrameLayout(this);
        scrim.setBackgroundColor(Color.argb(65, 7, 17, 31));
        scrim.setOnClickListener(v -> finish());

        card = new FrameLayout(this);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.parseColor("#0D1B2D"));
        bg.setCornerRadius(42f);
        bg.setStroke(3, Color.parseColor("#20C8F5"));
        card.setBackground(bg);
        card.setClipToOutline(true);
        card.setOnClickListener(v -> { /* keep inside card touchable */ });

        String mode = getIntent() != null ? getIntent().getStringExtra("mode") : "card";
        applyCardSize(mode != null ? mode : "card");

        webView = new WebView(this);
        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setCacheMode(WebSettings.LOAD_NO_CACHE);
        webView.setBackgroundColor(Color.TRANSPARENT);
        webView.addJavascriptInterface(new PopupBridge(), "KyrosNative");
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                request.grant(request.getResources());
            }
        });
        webView.setWebViewClient(new WebViewClient());
        webView.loadUrl(buildUrl(mode));

        card.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));
        scrim.addView(card);
        setContentView(scrim);
    }

    private String buildUrl(String mode) {
        if ("big".equalsIgnoreCase(mode)) {
            return BASE_POPUP_URL + "?big=1&wake=1";
        }
        return BASE_POPUP_URL + "?wake=1";
    }

    private void applyCardSize(String mode) {
        if (card == null || dm == null) return;
        float wFrac = 0.92f;
        int heightPx = (int) (dm.heightPixels * 0.54f);
        boolean isSmall = "small".equalsIgnoreCase(mode);
        if ("big".equalsIgnoreCase(mode)) {
            wFrac = 0.95f;
            heightPx = (int) (dm.heightPixels * 0.86f);
        } else if (isSmall) {
            wFrac = 0.78f;
            heightPx = (int) (74 * dm.density);
        }
        if (scrim != null) {
            scrim.setBackgroundColor(isSmall ? Color.TRANSPARENT : Color.argb(65, 7, 17, 31));
        }
        if (getWindow() != null) {
            if (isSmall) {
                getWindow().addFlags(WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL);
            } else {
                getWindow().clearFlags(WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL);
            }
        }
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
                (int) (dm.widthPixels * wFrac),
                heightPx
        );
        lp.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
        lp.bottomMargin = (int) (20 * dm.density);
        card.setLayoutParams(lp);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        String mode = intent != null ? intent.getStringExtra("mode") : "card";
        applyCardSize(mode != null ? mode : "card");
        if (webView != null) {
            webView.loadUrl(buildUrl(mode));
        }
    }

    public class PopupBridge {
        @JavascriptInterface
        public void closePopup() {
            runOnUiThread(() -> finish());
        }

        @JavascriptInterface
        public void setPopupMode(String mode) {
            runOnUiThread(() -> applyCardSize(mode));
        }
    }
}
