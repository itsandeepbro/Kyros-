package com.sandeep.kyros;

import android.webkit.WebView;

/**
 * Injected web bridge shared by the bottom overlay card and fallback popup.
 * It hooks the existing mini HUD form so prompts use the native hybrid provider /
 * Needle tool router, renders tool results, and shows native confirmation cards for
 * calls and WhatsApp actions.
 */
public final class KyrosWebBridge {
    private KyrosWebBridge() {
    }

    public static final String JS = """
            (function () {
              if (window.__kyrosNativeBridgeInstalled) return;
              window.__kyrosNativeBridgeInstalled = true;

              function el(id) { return document.getElementById(id); }

              function setReply(text, isError) {
                window.__kyrosNativeLastReply = text;
                var k = el('kyrosText');
                if (k) {
                  k.textContent = text;
                  k.style.color = isError ? '#f87171' : '';
                }
              }

              function showConfirm(payload) {
                var old = el('kyrosConfirmBar');
                if (old) old.remove();
                var data = payload.data || {};
                var confirmId = data.id || payload.id || '';
                var summary = data.summary || payload.summary || payload.message || 'Confirm action?';
                var bar = document.createElement('div');
                bar.id = 'kyrosConfirmBar';
                bar.style.cssText = 'position:fixed;left:10px;right:10px;bottom:86px;z-index:200;background:rgba(13,27,45,0.97);border:1px solid #20C8F5;border-radius:18px;padding:12px 14px;color:#F3F7FC;font-family:sans-serif;box-shadow:0 16px 42px rgba(0,0,0,0.65);';
                var text = document.createElement('div');
                text.textContent = summary;
                text.style.cssText = 'font-size:13px;line-height:1.4;margin-bottom:10px;';
                var row = document.createElement('div');
                row.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;';
                var cancel = document.createElement('button');
                cancel.type = 'button';
                cancel.textContent = 'Cancel';
                cancel.style.cssText = 'padding:8px 14px;border-radius:999px;border:1px solid #91A3B8;background:transparent;color:#F3F7FC;font-weight:700;';
                cancel.onclick = function () {
                  bar.remove();
                  setReply('Cancelled.', false);
                  if (window.KyrosNative && KyrosNative.confirmPending) {
                    KyrosNative.confirmPending(confirmId, false);
                  }
                };
                var ok = document.createElement('button');
                ok.type = 'button';
                ok.textContent = 'Confirm';
                ok.style.cssText = 'padding:8px 16px;border-radius:999px;border:none;background:#20C8F5;color:#07111F;font-weight:700;';
                ok.onclick = function () {
                  bar.remove();
                  setReply('Executing...', false);
                  if (window.KyrosNative && KyrosNative.confirmPending) {
                    KyrosNative.confirmPending(confirmId, true);
                  }
                };
                row.appendChild(cancel);
                row.appendChild(ok);
                bar.appendChild(text);
                bar.appendChild(row);
                document.body.appendChild(bar);
              }

              window.KyrosNativeResult = function (envelopeText) {
                var env;
                try { env = JSON.parse(envelopeText); } catch (e) { return; }
                var payload = env.payload || {};
                if (env.kind === 'chat') {
                  var oldLink = el('kyrosNativeLink');
                  if (oldLink) oldLink.remove();
                  if (payload.ok) {
                    var reply = payload.text || '';
                    setReply(reply, false);
                    if (payload.open_url) {
                      var link = document.createElement('a');
                      link.id = 'kyrosNativeLink';
                      link.href = 'http://127.0.0.1:8765' + payload.open_url;
                      link.target = '_blank';
                      link.rel = 'noopener noreferrer';
                      link.textContent = '↗ Open ' + payload.open_url;
                      link.style.cssText = 'display:inline-block;margin-top:6px;padding:5px 10px;border-radius:999px;background:rgba(32,200,245,0.16);border:1px solid #20C8F5;color:#20C8F5;font-size:11px;font-weight:700;text-decoration:none;';
                      var vh = el('viewHtml');
                      if (vh) vh.appendChild(link);
                    }
                    var hint = el('hudHint');
                    if (hint) {
                      hint.textContent = 'Provider: ' + (payload.provider || 'native')
                        + (payload.failover ? ' (failover)' : '')
                        + ' • ' + (payload.model || '');
                    }
                  } else {
                    setReply(payload.error || 'Request failed.', true);
                  }
                  return;
                }
                if (payload.requires_confirmation) {
                  showConfirm(payload);
                  return;
                }
                setReply(payload.message || (payload.ok ? 'Done.' : 'Action failed.'), !payload.ok);
              };

              function submitPrompt(msg) {
                var old = el('kyrosConfirmBar');
                if (old) old.remove();
                var oldLink = el('kyrosNativeLink');
                if (oldLink) oldLink.remove();
                var input = el('hudInput');
                if (input) input.value = '';
                window.__kyrosNativeLastYou = msg;
                window.__kyrosNativeLastReply = 'Thinking...';
                var you = el('youText');
                if (you) you.textContent = msg;
                setReply('Thinking...', false);
                var pill = el('pillState');
                var card = el('cardState');
                if (pill) pill.textContent = 'THINKING';
                if (card) card.textContent = 'THINKING';
                if (window.KyrosNative && KyrosNative.submitPrompt) {
                  KyrosNative.submitPrompt(msg);
                }
              }

              // Intercept on document capture so the legacy mini.html bubble listener
              // (including synthetic submit events from mic/quick actions) never runs.
              document.addEventListener('submit', function (ev) {
                var form = ev.target;
                if (!form || form.id !== 'hudForm') return;
                ev.preventDefault();
                ev.stopPropagation();
                ev.stopImmediatePropagation();
                var input = el('hudInput');
                var msg = input ? input.value.trim() : '';
                if (!msg) return;
                submitPrompt(msg);
              }, true);

              window.KyrosCallActive = function (active) {
                if (active) {
                  setReply('Muted during active or ringing call.', true);
                  var hint = el('hudHint');
                  if (hint) hint.textContent = 'Call in progress • wake word and TTS muted';
                }
              };

              // Keep the native reply visible even while the legacy HUD state poller runs.
              setInterval(function () {
                if (window.__kyrosNativeLastYou) {
                  var you = el('youText');
                  if (you && you.textContent !== window.__kyrosNativeLastYou) {
                    you.textContent = window.__kyrosNativeLastYou;
                  }
                }
                if (window.__kyrosNativeLastReply) {
                  var k = el('kyrosText');
                  if (k && k.textContent !== window.__kyrosNativeLastReply) {
                    k.textContent = window.__kyrosNativeLastReply;
                  }
                }
              }, 250);
            })();
            """;

    public static void install(WebView webView) {
        if (webView == null) {
            return;
        }
        try {
            webView.evaluateJavascript(JS, null);
        } catch (Exception ignored) {
        }
    }
}
