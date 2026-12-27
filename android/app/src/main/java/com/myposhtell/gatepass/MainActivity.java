package com.myposhtell.gatepass;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(GalleryPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                goBack();
            }
        });
    }

    /** Back goes to the previous screen, and closes the app on the home page (see web/src/backStack.tsx). */
    private void goBack() {
        WebView web = getBridge() == null ? null : getBridge().getWebView();
        if (web == null) {
            finish();
            return;
        }
        web.evaluateJavascript(
            "(function () { if (!(history.state && history.state.idx > 0)) return false; history.back(); return true; })()",
            wentBack -> {
                if (!"true".equals(wentBack)) finish();
            }
        );
    }
}
