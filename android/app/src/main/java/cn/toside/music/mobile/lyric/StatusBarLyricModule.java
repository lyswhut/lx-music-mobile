package cn.toside.music.mobile.lyric;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.util.Log;

import androidx.core.app.NotificationCompat;

import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;

import cn.toside.music.mobile.R;

public final class StatusBarLyricModule extends ReactContextBaseJavaModule {
  private static final String NAME = "StatusBarLyricModule";
  private static final String CHANNEL_ID = "status_bar_lyric";
  private static final int NOTIFICATION_ID = 0x4c59;
  private static final String[] ACTIONS = {"com.android.systemui.lyric", "miui.intent.action.LYRIC"};
  private static final int TICKER_FLAGS = getTickerFlags();
  private final NotificationManager notifications;
  private boolean channelCreated;
  private boolean enabled;

  StatusBarLyricModule(ReactApplicationContext context) {
    super(context);
    notifications = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
  }

  @Override
  public String getName() {
    return NAME;
  }

  @ReactMethod
  public void isSupported(Promise promise) {
    promise.resolve(Build.VERSION.SDK_INT >= Build.VERSION_CODES.O);
  }

  @ReactMethod
  public void setEnabled(boolean enabled) {
    if (!enabled) clearLyric();
    this.enabled = enabled;
  }

  @ReactMethod
  public void sendLyric(String line, String title, String artist, double durationMs, double positionMs) {
    if (!enabled || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
    if (line.trim().isEmpty()) {
      clearLyric();
      return;
    }
    broadcast(line, title, artist, (long) durationMs, (long) positionMs);
    if (!notifications.areNotificationsEnabled()) return;

    ReactApplicationContext context = getReactApplicationContext();
    try {
      if (!channelCreated) {
        NotificationChannel channel = new NotificationChannel(CHANNEL_ID,
            context.getString(R.string.status_bar_lyric_channel), NotificationManager.IMPORTANCE_LOW);
        channel.setSound(null, null);
        channel.setShowBadge(false);
        notifications.createNotificationChannel(channel);
        channelCreated = true;
      }
      Notification notification = new NotificationCompat.Builder(context, CHANNEL_ID)
          .setSmallIcon(R.drawable.ic_tile_music)
          .setContentTitle(title)
          .setContentText(line)
          .setTicker(line)
          .setShowWhen(false)
          .setSilent(true)
          .setOnlyAlertOnce(true)
          .build();
      notification.flags |= TICKER_FLAGS;
      notification.extras.putInt("ticker_icon", R.drawable.ic_tile_music);
      notification.extras.putBoolean("is_lyric", true);
      notification.extras.putString("lyric_text", line);
      notifications.notify(CHANNEL_ID, NOTIFICATION_ID, notification);
    } catch (SecurityException error) {
      Log.w(NAME, "Lyric notification blocked, using SystemUI broadcasts", error);
    }
  }

  @ReactMethod
  public void clearLyric() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
    if (enabled) broadcast("", "", "", 0, 0);
    notifications.cancel(CHANNEL_ID, NOTIFICATION_ID);
  }

  @Override
  public void invalidate() {
    if (enabled) setEnabled(false);
    super.invalidate();
  }

  private void broadcast(String line, String title, String artist, long durationMs, long positionMs) {
    ReactApplicationContext context = getReactApplicationContext();
    Intent intent = new Intent().setPackage("com.android.systemui")
        .putExtra("packageName", context.getPackageName())
        .putExtra("lyric", line)
        .putExtra("title", title)
        .putExtra("artist", artist)
        .putExtra("duration", durationMs)
        .putExtra("position", positionMs);
    for (String action : ACTIONS) {
      try {
        context.sendBroadcast(intent.setAction(action));
      } catch (SecurityException error) {
        Log.w(NAME, "SystemUI blocked " + action + ", continuing other lyric outputs", error);
      }
    }
  }

  // Flyme extends Notification. Other ROMs can still read the ticker and extras.
  private static int getTickerFlags() {
    try {
      return Notification.class.getField("FLAG_ALWAYS_SHOW_TICKER").getInt(null)
          | Notification.class.getField("FLAG_ONLY_UPDATE_TICKER").getInt(null)
          | Notification.FLAG_NO_CLEAR;
    } catch (ReflectiveOperationException | SecurityException error) {
      Log.d(NAME, "Flyme flags unavailable, using standard ticker");
      return 0;
    }
  }
}
