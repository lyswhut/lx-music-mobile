package cn.toside.music.mobile;

import android.animation.Animator;
import android.animation.AnimatorListenerAdapter;
import android.animation.ValueAnimator;
import android.content.Intent;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.service.quicksettings.TileService;
import android.view.View;
import android.window.SplashScreenView;

import androidx.annotation.RequiresApi;

import com.reactnativenavigation.NavigationActivity;

import cn.toside.music.mobile.system.SystemEntryModule;

public class MainActivity extends NavigationActivity {
  @Override
  protected void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    if (isFinishing()) return;
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      SplashExit.install(this);
    }
    if (savedInstanceState == null && (getIntent().getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0) {
      handleShortcut(getIntent());
    }
  }

  @Override
  public void onNewIntent(Intent intent) {
    super.onNewIntent(intent);
    handleShortcut(intent);
  }

  private void handleShortcut(Intent intent) {
    String action = intent.getStringExtra(SystemEntryModule.EXTRA_SHORTCUT);
    Uri uri = intent.getData();
    if (TileService.ACTION_QS_TILE_PREFERENCES.equals(intent.getAction())) {
      action = "sleep_timer";
    } else if (Intent.ACTION_VIEW.equals(intent.getAction()) && uri != null
        && "yuyin".equals(uri.getScheme()) && "shortcut".equals(uri.getAuthority())
        && uri.getPathSegments().size() == 1) {
      action = uri.getLastPathSegment();
    }
    // MainActivity is exported. Only accept launcher commands here.
    if ("resume".equals(action) || "daily".equals(action) || "shuffle_love".equals(action)
        || "search".equals(action) || "sleep_timer".equals(action)) {
      SystemEntryModule.dispatchShortcut(this, action);
    }
  }

  @RequiresApi(31)
  private static final class SplashExit {
    static void install(MainActivity activity) {
      activity.getSplashScreen().setOnExitAnimationListener(SplashExit::animate);
    }

    private static void animate(SplashScreenView splash) {
      View icon = splash.getIconView();
      int x = splash.getWidth() / 2;
      int y = splash.getHeight() / 2;
      int start = icon == null ? 0 : icon.getWidth() / 4;
      int end = (int) Math.hypot(x, y);
      GradientDrawable ring = new GradientDrawable();
      ring.setShape(GradientDrawable.OVAL);
      ring.setStroke(Math.round(2 * splash.getResources().getDisplayMetrics().density), 0x99FFFFFF);
      splash.getOverlay().add(ring);

      ValueAnimator exit = ValueAnimator.ofFloat(0f, 1f).setDuration(600);
      exit.addUpdateListener(animation -> {
        float t = animation.getAnimatedFraction();
        int radius = start + Math.round((end - start) * t);
        ring.setBounds(x - radius, y - radius, x + radius, y + radius);
        splash.setAlpha(1f - t);
      });
      exit.addListener(new AnimatorListenerAdapter() {
        @Override
        public void onAnimationEnd(Animator animation) {
          splash.remove();
        }
      });
      exit.start();
    }
  }
}
