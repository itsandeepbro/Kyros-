package com.sandeep.kyros;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

/**
 * Compact translucent floating pop-up card over active apps.
 * Replaces full-screen Chrome when Kyros wake word triggers.
 */
public class KyrosPopupActivity extends Activity {
    private static final String POPUP_URL = "http://127.0.0.1:8765/kyros_popup.html?wake=1";
    private WebView webView;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        DisplayMetrics dm = getResources().getDisplayMetrics();
        int cardWidth = (int) (dm.widthPixels * 0.92f);
        int cardHeight = (int) (dm.heightPixels * 0.56f);

        FrameLayout scrim = new FrameLayout(this);
        scrim.setBackgroundColor(Color.argb(115, 3, 8, 18));
        scrim.setOnClickListener(v -> finish());

        FrameLayout card = new FrameLayout(this);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.parseColor("#0D1B2D"));
        bg.setCornerRadius(42f);
        bg.setStroke(3, Color.parseColor("#20C8F5"));
        card.setBackground(bg);
        card.setClipToOutline(true);

        FrameLayout.LayoutParams cardLp = new FrameLayout.LayoutParams(cardWidth, cardHeight);
        cardLp.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
        cardLp.bottomMargin = (int) (28 * dm.density);
        card.setLayoutParams(cardLp);
        card.setOnClickListener(v -> { /* consume click inside card */ });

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
        webView.loadUrl(POPUP_URL);

        card.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));
        scrim.addView(card);
        setContentView(scrim);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (webView != null) {
            webView.loadUrl(POPUP_URL);
        }
    }

    public class PopupBridge {
        @JavascriptInterface
        public void closePopup() {
            runOnUiThread(() -> finish());
        }
    }
}
