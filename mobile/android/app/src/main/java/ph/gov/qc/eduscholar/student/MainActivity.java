package ph.gov.qc.eduscholar.student;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SystemChromePlugin.class);
        super.onCreate(savedInstanceState);

        createNotificationChannels();

        Window window = getWindow();
        View decorView = window.getDecorView();
        WindowCompat.setDecorFitsSystemWindows(window, false);

        // First-install default is Light Mode (#EEF4FD); SystemChromePlugin immediately syncs
        // persisted Dark Mode or System Default preferences upon WebView hydration.
        int initialBg = Color.parseColor("#EEF4FD");

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.setStatusBarContrastEnforced(false);
            window.setNavigationBarContrastEnforced(false);
            window.setStatusBarColor(Color.TRANSPARENT);
            window.setNavigationBarColor(Color.TRANSPARENT);
        } else {
            window.setStatusBarColor(initialBg);
            window.setNavigationBarColor(initialBg);
        }

        decorView.setBackgroundColor(initialBg);
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, decorView);
        if (controller != null) {
            // Every screen opens with the Royal Navy Aurora canopy, so status bar icons stay crisp white
            controller.setAppearanceLightStatusBars(false);
            controller.setAppearanceLightNavigationBars(true);
        }
    }

    /**
     * Registers dedicated Android 8+ (API 26+) notification channels matching EduScholar's
     * FCM backend categories with lock-screen privacy enabled (VISIBILITY_PRIVATE).
     */
    private void createNotificationChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager == null) return;

        int govBlue = Color.parseColor("#1D4ED8");

        registerChannel(
            manager,
            "eduscholar_applications",
            "Application & Scholarship Status",
            "Approvals, stage updates, and disbursement alerts for your scholarship applications.",
            NotificationManager.IMPORTANCE_HIGH,
            govBlue
        );
        registerChannel(
            manager,
            "eduscholar_documents",
            "Document Verification & Vault",
            "Document approvals, correction requests, and missing requirement reminders.",
            NotificationManager.IMPORTANCE_HIGH,
            govBlue
        );
        registerChannel(
            manager,
            "eduscholar_opportunities",
            "New Scholarships & Deadlines",
            "Newly opened Quezon City scholarships, bursaries, and upcoming renewal deadlines.",
            NotificationManager.IMPORTANCE_DEFAULT,
            govBlue
        );
        registerChannel(
            manager,
            "eduscholar_announcements",
            "QCYDO Announcements",
            "Official bulletins and advisories from the Quezon City Youth Development Office.",
            NotificationManager.IMPORTANCE_DEFAULT,
            govBlue
        );
        registerChannel(
            manager,
            "eduscholar_support",
            "Support & Messages",
            "Replies from the QCYDO Financial Aid Desk and support ticket updates.",
            NotificationManager.IMPORTANCE_HIGH,
            govBlue
        );
        registerChannel(
            manager,
            "eduscholar_general",
            "General EduScholar Updates",
            "Account notifications and general EduScholar service updates.",
            NotificationManager.IMPORTANCE_DEFAULT,
            govBlue
        );
    }

    private void registerChannel(
        NotificationManager manager,
        String id,
        String name,
        String description,
        int importance,
        int lightColor
    ) {
        NotificationChannel channel = new NotificationChannel(id, name, importance);
        channel.setDescription(description);
        channel.setShowBadge(true);
        channel.enableLights(true);
        channel.setLightColor(lightColor);
        channel.enableVibration(true);
        channel.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
        manager.createNotificationChannel(channel);
    }
}
