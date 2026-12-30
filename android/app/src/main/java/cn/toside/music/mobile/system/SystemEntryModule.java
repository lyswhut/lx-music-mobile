package cn.toside.music.mobile.system;

import android.app.Activity;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.service.quicksettings.TileService;

import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.modules.core.DeviceEventManagerModule;

import cn.toside.music.mobile.MainActivity;

public final class SystemEntryModule extends ReactContextBaseJavaModule {
  public static final String EXTRA_SHORTCUT = "yuyin_shortcut_action";
  static final String PREFS = "yuyin_system_entry";
  private static final String EVENT = "yuyin-system-action";
  private static final String PENDING = "pendingAction";
  private static SystemEntryModule active;
  private static String pendingShortcut;
  private int listeners;
  private final SharedPreferences state;

  SystemEntryModule(ReactApplicationContext context) {
    super(context);
    state = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
  }

  @Override
  public String getName() {
    return "SystemEntryModule";
  }

  @ReactMethod
  public void addListener(String eventName) {
    synchronized (SystemEntryModule.class) {
      if (++listeners == 1) active = this;
    }
  }

  @ReactMethod
  public void removeListeners(int count) {
    synchronized (SystemEntryModule.class) {
      listeners -= count;
      if (listeners == 0 && active == this) active = null;
    }
  }

  @Override
  public void invalidate() {
    synchronized (SystemEntryModule.class) {
      if (active == this) active = null;
    }
    super.invalidate();
  }

  static synchronized boolean isListening() {
    return active != null && active.getReactApplicationContext().hasActiveReactInstance();
  }

  public static synchronized void dispatchShortcut(Context context, String action) {
    if (isListening()) {
      active.getReactApplicationContext().getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class)
          .emit(EVENT, action);
      return;
    }
    pendingShortcut = action;
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(PENDING, action).apply();
    // Navigation starts the JS player from MainActivity. Don't re-deliver the saved
    // command as an intent extra when a cold media controller starts the app.
    if (!(context instanceof Activity)) {
      context.startActivity(new Intent(context, MainActivity.class)
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP));
    }
  }

  @ReactMethod
  public void getPendingShortcut(Promise promise) {
    synchronized (SystemEntryModule.class) {
      String action = pendingShortcut != null ? pendingShortcut : state.getString(PENDING, null);
      pendingShortcut = null;
      if (action != null) state.edit().remove(PENDING).apply();
      promise.resolve(action);
    }
  }

  @ReactMethod
  public void updateTileState(boolean playing, String title, String artist) {
    state.edit().putBoolean("playing", playing).putString("title", title).putString("artist", artist).apply();
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
      Context context = getReactApplicationContext();
      TileService.requestListeningState(context, new ComponentName(context, PlaybackTileService.class));
    }
  }

  @ReactMethod
  public void updateNotificationActions(boolean isFavorite, String playMode) {
    state.edit().putBoolean("isFavorite", isFavorite).putString("playMode", playMode).apply();
    // Session metadata is refreshed by the service's preference listener. Keep
    // the legacy music metadata broadcast inside this app for notification/widget clients.
    Context context = getReactApplicationContext();
    context.sendBroadcast(new Intent("com.android.music.metachanged").setPackage(context.getPackageName())
        .putExtra("track", state.getString("title", ""))
        .putExtra("artist", state.getString("artist", ""))
        .putExtra("playing", state.getBoolean("playing", false))
        .putExtra("isFavorite", isFavorite).putExtra("playMode", playMode));
  }

  @ReactMethod
  public void syncAutoCatalog(String json) {
    getReactApplicationContext().getSharedPreferences("yuyin_auto_catalog", Context.MODE_PRIVATE)
        .edit().putString("catalog", json).apply();
  }
}
