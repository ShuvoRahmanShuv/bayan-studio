package com.bayanstudio.app;

import android.os.Bundle;
import android.view.View;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.ProcessedRoute;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(BayanMediaPlugin.class);
        // Boot straight into /studio/index.html on first paint (avoids marketing page + html5mode redirect loop)
        bridgeBuilder.setRouteProcessor((basePath, path) -> {
            ProcessedRoute route = new ProcessedRoute();
            route.setAsset(true);
            route.setIgnoreAssetPath(false);
            String prefix = basePath != null ? basePath : "";
            if (path == null || "/".equals(path) || "/index.html".equals(path) || "/studio".equals(path) || "/studio/".equals(path)) {
                route.setPath(prefix + "/studio/index.html");
            } else {
                route.setPath(prefix + path);
            }
            return route;
        });
        super.onCreate(savedInstanceState);

        // Enforce proper Android 15 (API 35) edge-to-edge system bar & IME insets so status, gesture bars & keyboard never trap or cover Editor scrolling
        View content = findViewById(android.R.id.content);
        if (content != null) {
            ViewCompat.setOnApplyWindowInsetsListener(content, (v, windowInsets) -> {
                Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars()
                    | WindowInsetsCompat.Type.displayCutout()
                    | WindowInsetsCompat.Type.ime()
                );
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(content);
        }
    }
}
