package cn.toside.music.mobile.widget;

import android.content.SharedPreferences;

import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.modules.core.DeviceEventManagerModule;

import java.util.concurrent.atomic.AtomicReference;

public final class WidgetModule extends ReactContextBaseJavaModule {
  private static final long PENDING_ACTION_TTL_MS = 15_000;
  private static final AtomicReference<WidgetModule> active = new AtomicReference<>();
  private int listenerCount;

  WidgetModule(ReactApplicationContext context) {
    super(context);
  }

  @Override
  public String getName() {
    return "WidgetModule";
  }

  @ReactMethod
  public void updateMusicWidget(ReadableMap state) {
    ReactApplicationContext context = getReactApplicationContext();
    MusicWidgetProvider.preferences(context).edit()
        .putString("title", state.getString("title"))
        .putString("singer", state.getString("singer"))
        .putString("lyric", state.getString("lyric"))
        .putString("picUrl", state.getString("picUrl"))
        .putBoolean("isPlay", state.getBoolean("isPlay"))
        .putBoolean("isFavorite", state.getBoolean("isFavorite"))
        .apply();
    MusicWidgetProvider.updateWidgets(context.getApplicationContext(), null);
  }

  @ReactMethod
  public void consumePendingAction(Promise promise) {
    // Serialize with the receiver's dispatch-or-save decision on the main thread.
    getReactApplicationContext().runOnUiQueueThread(() -> {
      SharedPreferences state = MusicWidgetProvider.preferences(getReactApplicationContext());
      String action = state.getString("pendingAction", null);
      long age = System.currentTimeMillis() - state.getLong("pendingActionAt", 0);
      if (action != null) state.edit().remove("pendingAction").remove("pendingActionAt").apply();
      promise.resolve(age >= 0 && age <= PENDING_ACTION_TTL_MS ? action : null);
    });
  }

  @ReactMethod
  public void addListener(String eventName) {
    if (++listenerCount == 1) active.set(this);
  }

  @ReactMethod
  public void removeListeners(int count) {
    listenerCount -= count;
    if (listenerCount == 0) active.compareAndSet(this, null);
  }

  @Override
  public void invalidate() {
    active.compareAndSet(this, null);
    super.invalidate();
  }

  static boolean dispatchAction(String action) {
    WidgetModule module = active.get();
    if (module == null) return false;
    ReactApplicationContext context = module.getReactApplicationContext();
    if (!context.hasActiveReactInstance()) return false;
    context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class)
        .emit("widget-action", action);
    return true;
  }
}
