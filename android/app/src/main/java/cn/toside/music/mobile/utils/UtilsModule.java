package cn.toside.music.mobile.utils;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.BroadcastReceiver;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Rect;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import android.net.NetworkInfo;
import android.net.Uri;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Environment;
import android.os.FileUtils;
import android.provider.MediaStore;
import android.util.Log;
import android.util.LruCache;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;

import androidx.core.app.LocaleManagerCompat;
import androidx.core.content.FileProvider;
import androidx.core.graphics.ColorUtils;
import androidx.core.os.LocaleListCompat;

import com.facebook.react.ReactApplication;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.UIManager;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.bridge.WritableNativeArray;
import com.facebook.react.uimanager.UIManagerHelper;
import com.reactnativenavigation.NavigationActivity;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import cn.toside.music.mobile.widget.MusicWidgetProvider;

public class UtilsModule extends ReactContextBaseJavaModule {
  private static final ExecutorService ARTWORK_LOADER = Executors.newFixedThreadPool(2);
  private final LruCache<String, String> artworkAccents = new LruCache<>(64);
  private final Map<String, List<Promise>> pendingAccents = new HashMap<>();
  private final ReactApplicationContext reactContext;
  private final PlaylistCoverPicker coverPicker;
  private BroadcastReceiver screenOnOffReceiver;

  private int listenerCount = 0;

  UtilsEvent utilsEvent;

  UtilsModule(ReactApplicationContext reactContext) {
    super(reactContext);
    this.reactContext = reactContext;
    coverPicker = new PlaylistCoverPicker(reactContext);
    utilsEvent = new UtilsEvent(reactContext);
    registerScreenBroadcastReceiver();
  }

  @Override
  public String getName() {
    return "UtilsModule";
  }

  @ReactMethod
  public void pickPlaylistCover(Promise promise) {
    reactContext.runOnUiQueueThread(() -> coverPicker.open(getCurrentActivity(), promise));
  }

  @ReactMethod
  public void extractArtworkAccent(String url, Promise promise) {
    if (url == null || url.isEmpty()) {
      promise.resolve(null);
      return;
    }
    synchronized (pendingAccents) {
      String cached = artworkAccents.get(url);
      if (cached != null) {
        promise.resolve(cached);
        return;
      }
      List<Promise> requests = pendingAccents.get(url);
      if (requests != null) {
        requests.add(promise);
        return;
      }
      requests = new ArrayList<>();
      requests.add(promise);
      pendingAccents.put(url, requests);
    }
    ARTWORK_LOADER.execute(() -> {
      String accent;
      try {
        accent = readArtworkAccent(url);
      } catch (IOException | SecurityException | IllegalArgumentException e) {
        accent = null;
      }
      List<Promise> requests;
      synchronized (pendingAccents) {
        if (accent != null) artworkAccents.put(url, accent);
        requests = pendingAccents.remove(url);
      }
      for (Promise request : requests) request.resolve(accent);
    });
  }

  private String readArtworkAccent(String url) throws IOException {
    Bitmap cover = MusicWidgetProvider.loadArtwork(reactContext, url);
    Bitmap sample = Bitmap.createScaledBitmap(cover, 64, 64, true);
    cover.recycle();
    int[] colors = MusicWidgetProvider.dominantColors(sample, 8);
    sample.recycle();

    // Swatches are ordered by area. Reward chroma without letting a tiny neon highlight win.
    float[] hsl = new float[3];
    float bestScore = 0.08f;
    int best = 0;
    for (int i = 0; i < colors.length; i++) {
      ColorUtils.colorToHSL(colors[i], hsl);
      hsl[1] = Math.min(0.74f, hsl[1]);
      float chroma = hsl[1] * (1f - Math.abs(2f * hsl[2] - 1f));
      float score = chroma / (1f + 0.18f * i);
      if (score > bestScore) {
        bestScore = score;
        best = ColorUtils.HSLToColor(hsl);
      }
    }
    return best == 0 ? null : String.format(Locale.ROOT, "#%06X", best & 0xffffff);
  }

  @ReactMethod
  public void localMusicTags(String path, Promise promise) {
    AsyncTask.runTask(() -> OfflineMusic.tags(reactContext, path), promise);
  }

  @ReactMethod
  public void savedMusicFormat(String path, Promise promise) {
    AsyncTask.runTask(() -> OfflineMusic.format(reactContext, path), promise);
  }

  @ReactMethod
  @SuppressWarnings("deprecation")
  public void isNetworkConnected(Promise promise) {
    ConnectivityManager manager = (ConnectivityManager) reactContext.getSystemService(Context.CONNECTIVITY_SERVICE);
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      promise.resolve(manager.getActiveNetwork() != null);
    } else {
      NetworkInfo network = manager.getActiveNetworkInfo();
      promise.resolve(network != null && network.isConnected());
    }
  }

  @ReactMethod
  @SuppressWarnings("deprecation")
  public void getNetworkState(Promise promise) {
    ConnectivityManager manager = (ConnectivityManager) reactContext.getSystemService(Context.CONNECTIVITY_SERVICE);
    boolean connected;
    boolean isWifi;
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      NetworkCapabilities caps = manager.getNetworkCapabilities(manager.getActiveNetwork());
      connected = caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
      isWifi = connected && caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI);
    } else {
      NetworkInfo network = manager.getActiveNetworkInfo();
      connected = network != null && network.isConnected();
      isWifi = connected && network.getType() == ConnectivityManager.TYPE_WIFI;
    }
    WritableMap state = Arguments.createMap();
    state.putBoolean("connected", connected);
    state.putBoolean("isWifi", isWifi);
    promise.resolve(state);
  }

  @ReactMethod
  public void publishMusic(String tmp, String title, String artist, String album, int seconds, Promise promise) {
    AsyncTask.runTask(() -> OfflineMusic.publish(reactContext, tmp, title, artist, album, seconds), promise);
  }

  @ReactMethod
  public void addListener(String eventName) {
    if (listenerCount == 0) {
      // Set up any upstream listeners or background tasks as necessary
    }

    listenerCount += 1;
  }

  @ReactMethod
  public void removeListeners(Integer count) {
    listenerCount -= count;
    if (listenerCount == 0) {
      // Remove upstream listeners, stop unnecessary background tasks
    }
  }

  private void registerScreenBroadcastReceiver() {
    final IntentFilter theFilter = new IntentFilter();
    /** System Defined Broadcast */
    theFilter.addAction(Intent.ACTION_SCREEN_ON);
    theFilter.addAction(Intent.ACTION_SCREEN_OFF);

    screenOnOffReceiver = new BroadcastReceiver() {
      @Override
      public void onReceive(Context context, Intent intent) {
        String strAction = intent.getAction();

        WritableMap params = Arguments.createMap();

        switch (Objects.requireNonNull(strAction)) {
          case Intent.ACTION_SCREEN_OFF:

            params.putString("state", "OFF");
            utilsEvent.sendEvent(utilsEvent.SCREEN_STATE, params);
            break;
          case Intent.ACTION_SCREEN_ON:
            params.putString("state", "ON");
            utilsEvent.sendEvent(utilsEvent.SCREEN_STATE, params);
            break;
        }
      }
    };

    reactContext.registerReceiver(screenOnOffReceiver, theFilter);
  }

  @ReactMethod
  public void reloadAccount() {
    ReactApplication app = (ReactApplication) reactContext.getApplicationContext();
    reactContext.runOnUiQueueThread(() -> {
      // Detach the old screens before React reattaches roots to the new account.
      Activity activity = reactContext.getCurrentActivity();
      if (activity instanceof NavigationActivity) ((NavigationActivity) activity).onReload();
      app.getReactNativeHost().getReactInstanceManager().recreateReactContextInBackground();
    });
  }

  @Override
  public void invalidate() {
    reactContext.unregisterReceiver(screenOnOffReceiver);
    super.invalidate();
  }

  @ReactMethod
  public void exitApp() {
    // https://github.com/wumke/react-native-exit-app/blob/master/android/src/main/java/com/github/wumke/RNExitApp/RNExitAppModule.java
    // android.os.Process.killProcess(android.os.Process.myPid());

    // https://stackoverflow.com/questions/6330200/how-to-quit-android-application-programmatically
    Activity currentActivity = reactContext.getCurrentActivity();
    Log.d("Utils", "Exit app...");
    if (currentActivity == null) {
      Log.d("Utils", "killProcess");
      android.os.Process.killProcess(android.os.Process.myPid());
    } else {
      currentActivity.finishAndRemoveTask();
      System.exit(0);
    }
  }

  @ReactMethod
  public void getSupportedAbis(Promise promise) {
    // https://github.com/react-native-device-info/react-native-device-info/blob/ff8f672cb08fa39a887567d6e23e2f08778e8340/android/src/main/java/com/learnium/RNDeviceInfo/RNDeviceModule.java#L877
    WritableArray array = new WritableNativeArray();
    for (String abi : Build.SUPPORTED_ABIS) {
      array.pushString(abi);
    }
    promise.resolve(array);
  }

  @ReactMethod
  public void installApk(String filePath, String fileProviderAuthority, Promise promise) {
    // https://github.com/mikehardy/react-native-update-apk/blob/master/android/src/main/java/net/mikehardy/rnupdateapk/RNUpdateAPK.java
    File file = new File(filePath);
    if (!file.exists()) {
      Log.e("Utils", "installApk: file doe snot exist '" + filePath + "'");
      // FIXME this should take a promise and fail it
      promise.reject("Utils", "installApk: file doe snot exist '" + filePath + "'");
      return;
    }

    if (Build.VERSION.SDK_INT >= 24) {
      // API24 and up has a package installer that can handle FileProvider content:// URIs
      Uri contentUri;
      try {
        contentUri = FileProvider.getUriForFile(getReactApplicationContext(), fileProviderAuthority, file);
      } catch (Exception e) {
        // FIXME should be a Promise.reject really
        Log.e("Utils", "installApk exception with authority name '" + fileProviderAuthority + "'", e);
        promise.reject("Utils", "installApk exception with authority name '" + fileProviderAuthority + "'");
        return;
        // throw e;
      }
      Intent installApp = new Intent(Intent.ACTION_INSTALL_PACKAGE);
      installApp.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
      installApp.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
      installApp.setData(contentUri);
      installApp.putExtra(Intent.EXTRA_INSTALLER_PACKAGE_NAME, reactContext.getApplicationInfo().packageName);
      reactContext.startActivity(installApp);
      promise.resolve(null);
    } else {
      // Old APIs do not handle content:// URIs, so use an old file:// style
      String cmd = "chmod 777 " + file;
      try {
        Runtime.getRuntime().exec(cmd);
      } catch (Exception e) {
        // e.printStackTrace();
        Log.e("Utils", "installApk exception : " + e.getMessage(), e);
        promise.reject("Utils", e.getMessage());
      }
      Intent intent = new Intent(Intent.ACTION_VIEW);
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
      intent.setDataAndType(Uri.parse("file://" + file), "application/vnd.android.package-archive");
      reactContext.startActivity(intent);
      promise.resolve(null);
    }
  }

  @ReactMethod
  public void performHaptic(String type) {
    final Activity activity = getCurrentActivity();
    if (activity == null) return;
    activity.runOnUiThread(() -> {
      Window window = activity.getWindow();
      if (window == null) return;
      View decor = window.getDecorView();
      int constant;
      if ("tick".equals(type)) {
        constant = HapticFeedbackConstants.CLOCK_TICK;
      } else if ("confirm".equals(type)) {
        constant = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
            ? HapticFeedbackConstants.CONFIRM
            : HapticFeedbackConstants.CONTEXT_CLICK;
      } else if ("longPress".equals(type)) {
        constant = HapticFeedbackConstants.LONG_PRESS;
      } else {
        constant = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
            ? HapticFeedbackConstants.CONTEXT_CLICK
            : HapticFeedbackConstants.KEYBOARD_TAP;
      }
      decor.performHapticFeedback(constant, HapticFeedbackConstants.FLAG_IGNORE_GLOBAL_SETTING);
    });
  }

  @ReactMethod
  public void screenkeepAwake() {
    // https://github.com/corbt/react-native-keep-awake/blob/master/android/src/main/java/com/corbt/keepawake/KCKeepAwake.java
    final Activity activity = getCurrentActivity();

    if (activity != null) {
      activity.runOnUiThread(() -> {
        activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
      });
    }
  }

  @ReactMethod
  public void screenUnkeepAwake() {
    // https://github.com/corbt/react-native-keep-awake/blob/master/android/src/main/java/com/corbt/keepawake/KCKeepAwake.java
    final Activity activity = getCurrentActivity();

    if (activity != null) {
      activity.runOnUiThread(() -> {
        activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
      });
    }
  }

  /**
   Gets the device's WiFi interface IP address
   @return device's WiFi IP if connected to WiFi, else '0.0.0.0'
   */
  @ReactMethod
  public void getWIFIIPV4Address(final Promise promise) throws Exception {
    // https://github.com/pusherman/react-native-network-info/blob/master/android/src/main/java/com/pusherman/networkinfo/RNNetworkInfo.java
    WifiManager wifi = (WifiManager) reactContext.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
    new Thread(new Runnable() {
      public void run() {
        try {
          WifiInfo info = wifi.getConnectionInfo();
          int ipAddress = info.getIpAddress();
          @SuppressLint("DefaultLocale") String stringip = String.format("%d.%d.%d.%d", (ipAddress & 0xff), (ipAddress >> 8 & 0xff),
            (ipAddress >> 16 & 0xff), (ipAddress >> 24 & 0xff));
          promise.resolve(stringip);
        }catch (Exception e) {
          promise.resolve(null);
        }
      }
    }).start();
  }

  // https://stackoverflow.com/a/26117646
  @ReactMethod
  public void getDeviceName(final Promise promise) {
    String manufacturer = Build.MANUFACTURER;
    String model = Build.MODEL;
    if (model.startsWith(manufacturer)) {
      promise.resolve(capitalize(model));
    } else {
      promise.resolve(capitalize(manufacturer) + " " + model);
    }
  }
  private String capitalize(String s) {
    if (s == null || s.isEmpty()) {
      return "";
    }
    char first = s.charAt(0);
    if (Character.isUpperCase(first)) {
      return s;
    } else {
      return Character.toUpperCase(first) + s.substring(1);
    }
  }

  @ReactMethod
  public void isNotificationsEnabled(final Promise promise) {
    new Thread(() -> {
      boolean enabled = NotificationPermissionUtil.isNotificationsEnabled(
        reactContext.getApplicationContext());
      promise.resolve(enabled);
    }).start();
  }

  @ReactMethod
  public void openNotificationPermissionActivity(Promise promise) {
    new Thread(() -> {
      boolean result = NotificationPermissionUtil.openNotificationPermissionActivity(
        reactContext.getApplicationContext());
      promise.resolve(result);
    }).start();
  }

  @ReactMethod
  public void shareText(String shareTitle, String title, String text) {
    Intent shareIntent = new Intent(Intent.ACTION_SEND);
    shareIntent.setType("text/plain");
    shareIntent.putExtra(Intent.EXTRA_TEXT,text);
    shareIntent.putExtra(Intent.EXTRA_SUBJECT, title);
    Objects.requireNonNull(reactContext.getCurrentActivity()).startActivity(Intent.createChooser(shareIntent, shareTitle));
  }

  @ReactMethod
  public void captureViewPoster(int viewTag, String title, boolean share, Promise promise) {
    reactContext.runOnUiQueueThread(() -> {
      try {
        UIManager manager = UIManagerHelper.getUIManagerForReactTag(reactContext, viewTag);
        View view = manager == null ? null : manager.resolveView(viewTag);
        if (view == null || view.getWidth() == 0 || view.getHeight() == 0) {
          promise.reject("E_POSTER", "Poster view is not ready");
          return;
        }
        float scale = Math.min(1440f / view.getWidth(), 2560f / view.getHeight());
        Bitmap bitmap = Bitmap.createBitmap(Math.round(view.getWidth() * scale),
            Math.round(view.getHeight() * scale), Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        canvas.scale(scale, scale);
        view.draw(canvas);
        new Thread(() -> savePoster(bitmap, title, share, promise)).start();
      } catch (RuntimeException e) {
        promise.reject("E_POSTER", e);
      }
    });
  }

  private void savePoster(Bitmap bitmap, String title, boolean share, Promise promise) {
    try {
      String name = OfflineMusic.fileStem(title) + "-" + System.currentTimeMillis() + ".png";
      File cache = null;
      // The FileProvider in file_paths.xml only exposes the app cache.
      if (share || Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
        File directory = new File(reactContext.getCacheDir(), Environment.DIRECTORY_PICTURES);
        if (!directory.mkdirs() && !directory.isDirectory()) throw new IOException("Cannot create poster directory");
        cache = new File(directory, name);
        try (FileOutputStream out = new FileOutputStream(cache)) {
          writePng(bitmap, out);
        }
      }
      Uri saved = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
          ? publishPoster(bitmap, name, cache) : Uri.fromFile(cache);
      if (share) {
        Uri stream = FileProvider.getUriForFile(reactContext, reactContext.getPackageName() + ".provider", cache);
        reactContext.runOnUiQueueThread(() -> sharePoster(stream, title, saved, promise));
      } else {
        promise.resolve(saved.toString());
      }
    } catch (IOException | RuntimeException e) {
      promise.reject("E_POSTER", e);
    } finally {
      bitmap.recycle();
    }
  }

  private static void writePng(Bitmap bitmap, OutputStream out) throws IOException {
    if (!bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)) throw new IOException("Cannot encode poster");
  }

  private Uri publishPoster(Bitmap bitmap, String name, File cache) throws IOException {
    ContentResolver resolver = reactContext.getContentResolver();
    ContentValues values = new ContentValues();
    values.put(MediaStore.Images.Media.DISPLAY_NAME, name);
    values.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
    values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/云商音乐");
    values.put(MediaStore.Images.Media.IS_PENDING, 1);
    Uri uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
    if (uri == null) throw new IOException("Cannot create poster");
    boolean complete = false;
    try {
      try (OutputStream out = resolver.openOutputStream(uri)) {
        if (out == null) throw new IOException("Cannot open poster");
        if (cache == null) {
          writePng(bitmap, out);
        } else {
          try (FileInputStream in = new FileInputStream(cache)) {
            FileUtils.copy(in, out);
          }
        }
      }
      values.clear();
      values.put(MediaStore.Images.Media.IS_PENDING, 0);
      if (resolver.update(uri, values, null, null) != 1) throw new IOException("Cannot publish poster");
      complete = true;
      return uri;
    } finally {
      if (!complete) resolver.delete(uri, null, null);
    }
  }

  private void sharePoster(Uri stream, String title, Uri saved, Promise promise) {
    Activity activity = getCurrentActivity();
    if (activity == null) {
      promise.reject("E_SHARE", "No activity available to share poster");
      return;
    }
    Intent intent = new Intent(Intent.ACTION_SEND)
        .setType("image/png")
        .putExtra(Intent.EXTRA_STREAM, stream)
        .putExtra(Intent.EXTRA_SUBJECT, title)
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
    intent.setClipData(ClipData.newRawUri(title, stream));
    try {
      activity.startActivity(Intent.createChooser(intent, title));
      promise.resolve(saved.toString());
    } catch (ActivityNotFoundException | SecurityException e) {
      promise.reject("E_SHARE", e);
    }
  }

  // https://stackoverflow.com/questions/73463341/in-per-app-language-how-to-get-app-locale-in-api-33-if-system-locale-is-diffe
  @ReactMethod
  public void getSystemLocales(Promise promise) {
    Locale locale = null;
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      LocaleListCompat list = LocaleManagerCompat.getSystemLocales(reactContext);
      if (!list.isEmpty()) {
        locale = list.get(0);
      } else {
        promise.resolve(null);
        return;
      }
    } else {
      locale = Locale.getDefault();
    }
    if (locale == null) {
      promise.resolve("");
      return;
    }

    // 格式化成 zh_cn、en_us 等
    String language = locale.getLanguage(); // zh, en
    String country = locale.getCountry();   // CN, US
    String localeStr;

    if (!country.isEmpty()) {
      localeStr = language.toLowerCase() + "_" + country.toLowerCase();
    } else {
      localeStr = language.toLowerCase();
    }

    promise.resolve(localeStr);
  }

  // https://github.com/Anthonyzou/react-native-full-screen/blob/master/android/src/main/java/com/rn/full/screen/FullScreen.java
  //  @ReactMethod
  //  public void onFullScreen() {
  //    UiThreadUtil.runOnUiThread(() -> {
  //      Activity currentActivity = reactContext.getCurrentActivity();
  //      if (currentActivity == null) return;
  //      currentActivity.getWindow().getDecorView().setSystemUiVisibility(
  //        View.SYSTEM_UI_FLAG_LAYOUT_STABLE
  //          | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
  //          | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
  //          | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION // hide nav bar
  //          | View.SYSTEM_UI_FLAG_FULLSCREEN // hide status bar
  //          | View.SYSTEM_UI_FLAG_IMMERSIVE
  //      );
  //    });
  //  }
  //  @ReactMethod
  //  public void offFullScreen() {
  //    UiThreadUtil.runOnUiThread(() -> {
  //      Activity currentActivity = reactContext.getCurrentActivity();
  //      if (currentActivity == null) return;
  //      currentActivity.getWindow().getDecorView().setSystemUiVisibility(
  //        View.SYSTEM_UI_FLAG_LAYOUT_STABLE
  //          | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
  //          | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
  //      );
  //    });
  //  }

  @ReactMethod
  public void getWindowSize(Promise promise) {
    WritableMap params = Arguments.createMap();

    Activity currentActivity = reactContext.getCurrentActivity();
    if (currentActivity == null) {
      params.putInt("width", 0);
      params.putInt("height", 0);
      promise.resolve(params);
      return;
    }
    // 获取当前应用可用区域大小
    Window window = currentActivity.getWindow();
    Rect rect = new Rect();
    window.getDecorView().getWindowVisibleDisplayFrame(rect);
    // View decorView = window.getDecorView();
    // int width = decorView.getMeasuredWidth();
    // int height = decorView.getMeasuredHeight();
    params.putInt("width", rect.width());
    params.putInt("height", rect.height());
    promise.resolve(params);
  }

  @ReactMethod
  public void isIgnoringBatteryOptimization(Promise promise) {
    new Thread(() -> {
      boolean result = BatteryOptimizationUtil.isIgnoringBatteryOptimization(
        reactContext.getApplicationContext(),
        reactContext.getPackageName()
      );
      promise.resolve(result);
    }).start();
  }

  @ReactMethod
  public void requestIgnoreBatteryOptimization(Promise promise) {
    new Thread(() -> {
      try {
        boolean result = BatteryOptimizationUtil.requestIgnoreBatteryOptimization(
          reactContext.getApplicationContext(),
          reactContext.getPackageName()
        );
        promise.resolve(result);
      } catch (Exception e) {
        promise.reject("ERROR", e);
      }
    }).start();
  }
}

