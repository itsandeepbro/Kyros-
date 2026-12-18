package com.sandeep.kyros;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

public class MainActivity extends AppCompatActivity {
    private static final String KYROS_UI_URL = "http://127.0.0.1:8765/";
    private static final int REQ_PERMS = 101;
    private WebView webView;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestRuntimePermissions();

        webView = new WebView(this);
        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setCacheMode(WebSettings.LOAD_NO_CACHE);

        webView.addJavascriptInterface(new KyrosNativeBridge(), "KyrosNative");
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                request.grant(request.getResources());
            }
        });
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                if (req.isForMainFrame()) {
                    String offlineHtml = "<html><body style='background:#07111F;color:#F3F7FC;font-family:sans-serif;padding:28px;text-align:center'>"
                            + "<h2 style='color:#20C8F5'>KYROS Server Offline</h2>"
                            + "<p style='color:#91A3B8'>Start Termux backend: <code>kyroswake</code> (or <code>bash ~/start_kyros.sh</code>)</p>"
                            + "<button onclick=\"location.href='" + KYROS_UI_URL + "'\" style='background:#20C8F5;color:#07111F;border:none;padding:12px 20px;border-radius:12px;font-weight:bold'>Retry</button>"
                            + "</body></html>";
                    view.loadDataWithBaseURL(null, offlineHtml, "text/html", "UTF-8", null);
                }
            }
        });
        setContentView(webView);
        webView.loadUrl(KYROS_UI_URL);

        if (Settings.canDrawOverlays(this)) {
            startOverlayService();
        }
    }

    private void requestRuntimePermissions() {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                ActivityCompat.requestPermissions(this, new String[]{
                        Manifest.permission.RECORD_AUDIO,
                        Manifest.permission.POST_NOTIFICATIONS
                }, REQ_PERMS);
            } else {
                ActivityCompat.requestPermissions(this, new String[]{
                        Manifest.permission.RECORD_AUDIO
                }, REQ_PERMS);
            }
        }
    }

    private void startOverlayService() {
        Intent svc = new Intent(this, KyrosOverlayService.class);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            startForegroundService(svc);
        } else {
            startService(svc);
        }
    }

    public class KyrosNativeBridge {
        @JavascriptInterface
        public boolean canDrawOverlays() {
            return Settings.canDrawOverlays(MainActivity.this);
        }

        @JavascriptInterface
        public void requestOverlayPermission() {
            if (!Settings.canDrawOverlays(MainActivity.this)) {
                Intent i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:" + getPackageName()));
                startActivity(i);
            } else {
                startOverlayService();
            }
        }

        @JavascriptInterface
        public void openAccessibilitySettings() {
            startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS));
        }

        @JavascriptInterface
        public void openPopup() {
            Intent i = new Intent(MainActivity.this, KyrosPopupActivity.class);
            i.putExtra("wake", true);
            startActivity(i);
        }

        @JavascriptInterface
        public void startOverlay() {
            if (Settings.canDrawOverlays(MainActivity.this)) {
                startOverlayService();
            } else {
                requestOverlayPermission();
            }
        }

        @JavascriptInterface
        public void stopOverlay() {
            stopService(new Intent(MainActivity.this, KyrosOverlayService.class));
        }
    }
}
