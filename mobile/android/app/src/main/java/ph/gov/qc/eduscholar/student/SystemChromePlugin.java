package ph.gov.qc.eduscholar.student;

import android.graphics.Color;
import android.os.Build;
import android.view.View;
import android.view.Window;
import android.webkit.WebView;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Lightweight native Android bridge synchronized with EduScholar's Light / Dark / System theme.
 *
 * Ensures both the top status bar and bottom navigation/gesture bar blend seamlessly with the
 * app's current canvas (#EEF4FD in Light Mode, #060D1C in Dark Mode) across Android API 24-36,
 * including older WebViews where Capacitor pads the DecorView and newer edge-to-edge Android 15/16.
 */
@CapacitorPlugin(name = "EduScholarSystemBars")
public class SystemChromePlugin extends Plugin {

    @PluginMethod
    public void setThemeAppearance(PluginCall call) {
        final boolean isDark = Boolean.TRUE.equals(call.getBoolean("isDark", false));
        final String backgroundHex = call.getString("backgroundColor", isDark ? "#060D1C" : "#EEF4FD");
        final boolean useDarkStatusIcons = Boolean.TRUE.equals(
            call.getBoolean("lightStatusBar", !isDark)
        );
        final boolean useDarkNavIcons = Boolean.TRUE.equals(
            call.getBoolean("lightNavigationBar", !isDark)
        );

        getBridge().executeOnMainThread(() -> {
            try {
                Window window = getActivity().getWindow();
                View decorView = window.getDecorView();

                int bgColor;
                try {
                    bgColor = Color.parseColor(backgroundHex);
                } catch (IllegalArgumentException ignored) {
                    bgColor = Color.parseColor(isDark ? "#060D1C" : "#EEF4FD");
                }

                // Enable true edge-to-edge without black/gray forced contrast strips
                WindowCompat.setDecorFitsSystemWindows(window, false);

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    window.setStatusBarContrastEnforced(false);
                    window.setNavigationBarContrastEnforced(false);
                }

                // Set transparent system bars on API 29+ (true edge-to-edge) and matching canvas
                // color on API 24-28 where transparent nav bars may render opaque black on some OEMs
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    window.setStatusBarColor(Color.TRANSPARENT);
                    window.setNavigationBarColor(Color.TRANSPARENT);
                } else {
                    window.setStatusBarColor(bgColor);
                    window.setNavigationBarColor(bgColor);
                }

                // Sync DecorView & WebView backing colors so inset/overscroll regions always match theme
                decorView.setBackgroundColor(bgColor);
                WebView webView = getBridge().getWebView();
                if (webView != null) {
                    webView.setBackgroundColor(bgColor);
                }

                WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, decorView);
                if (controller != null) {
                    controller.setAppearanceLightStatusBars(useDarkStatusIcons);
                    controller.setAppearanceLightNavigationBars(useDarkNavIcons);
                }

                call.resolve();
            } catch (Exception ex) {
                call.reject("Unable to apply system bar theme: " + ex.getMessage(), ex);
            }
        });
    }
}
