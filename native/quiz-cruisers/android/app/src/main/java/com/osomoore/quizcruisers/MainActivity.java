package com.osomoore.quizcruisers;

import android.content.res.Configuration;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.WindowManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public final class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        if (getBridge() != null) {
            WebView webView = getBridge().getWebView();
            webView.setFocusableInTouchMode(true);
            webView.requestFocus();
        }
    }

    @Override
    protected void load() {
        // Identify TV before Capacitor begins loading the page.
        if ((getResources().getConfiguration().uiMode & Configuration.UI_MODE_TYPE_MASK)
                == Configuration.UI_MODE_TYPE_TELEVISION) {
            WebView webView = findViewById(com.getcapacitor.android.R.id.webview);
            WebSettings settings = webView.getSettings();
            settings.setUserAgentString(settings.getUserAgentString() + " QuizCruisersFireTV");
        }
        super.load();
    }

    @Override public void onResume() {
        super.onResume();
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        enterImmersiveMode();
    }
    @Override public void onPause() {
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        super.onPause();
    }
    @Override public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) enterImmersiveMode();
    }
    private void enterImmersiveMode() {
        WindowInsetsControllerCompat insets = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        insets.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        insets.hide(WindowInsetsCompat.Type.systemBars());
    }
    @Override public boolean dispatchKeyEvent(KeyEvent event) {
        switch (event.getKeyCode()) {
            case KeyEvent.KEYCODE_BUTTON_MODE:
                return true;
            case KeyEvent.KEYCODE_BUTTON_B:
                super.dispatchKeyEvent(event);
                return true;
            case KeyEvent.KEYCODE_BACK:
                if (event.getAction() == KeyEvent.ACTION_UP && !event.isCanceled()
                        && (event.getFlags() & KeyEvent.FLAG_FALLBACK) == 0) {
                    getOnBackPressedDispatcher().onBackPressed();
                }
                return true;
            default:
                return super.dispatchKeyEvent(event);
        }
    }
}
