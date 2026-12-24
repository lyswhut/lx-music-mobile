package cn.toside.music.mobile.utils;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.Rect;
import android.graphics.drawable.ColorDrawable;
import android.net.Uri;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.util.Log;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;

import androidx.core.app.LocaleManagerCompat;
import androidx.core.content.FileProvider;
import androidx.core.os.LocaleListCompat;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.exifinterface.media.ExifInterface;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.bridge.WritableNativeArray;

import java.io.File;
import java.io.FileOutputStream;
import java.util.Locale;
import java.util.Objects;

public class UtilsModule extends ReactContextBaseJavaModule {
  /** 头像裁剪解码时整图长边的上限：512 方图远用不到更高分辨率，限住峰值内存 */
  private static final int MAX_DECODE_DIM = 2048;

  private final ReactApplicationContext reactContext;

  private int listenerCount = 0;

  // ---------- 手势栏融合看门狗 ----------
  // RNN 每次屏幕转场都会把窗口抢回非 edge 布局（setDecorFitsSystemWindows(true)），
  // JS 事件经桥接回来至少晚 1-2 帧，肉眼能看到手势栏跳变。
  // 看门狗挂在 GlobalLayout 上：同一帧内发现被抢回就立刻抢回来，错误状态来不及绘制。
  private boolean gestureFusionEnabled = false;
  private int gestureFusionColor = 0;
  private boolean gestureFusionLightIcons = false;
  // 记录已挂看门狗的 decor：Activity 重建后 decor 会换，需重挂
  private View gestureFusionDecor = null;

  UtilsEvent utilsEvent;

  UtilsModule(ReactApplicationContext reactContext) {
    super(reactContext);
    this.reactContext = reactContext;
    utilsEvent = new UtilsEvent(reactContext);
    registerScreenBroadcastReceiver();
  }

  @Override
  public String getName() {
    return "UtilsModule";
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

    BroadcastReceiver screenOnOffReceiver = new BroadcastReceiver() {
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

  /**
   * 把系统手势导航栏与 App 底栏融成同一块底色（edge-to-edge 版）：
   * 1. 内容延伸到手势栏之下，App 底栏自己铺到物理屏幕底边——手势条直接浮在
   *    底栏像素上，不再依赖「系统透出窗口底色」这种各 ROM 表现不一的路子；
   * 2. 导航栏设成透明，关掉 Android 10+ 对手势条的强制对比度蒙层；
   * 3. 窗口底色仍同步为主题 bg：RNN 在转场时会把布局抢回非 edge 模式，
   *    那些过渡帧里透出的也是这层，不会闪出色带；
   * 4. 手势条明暗按主题走（浅色底用深色条）。
   * 主题切换、每个屏幕 componentDidAppear 时从 JS 再调一次即可（RNN 会重置布局模式），
   * 整段在 UI 线程执行。
   */
  @ReactMethod
  public void setGestureBarAppearance(String colorHex, boolean lightIcons) {
    Activity activity = reactContext.getCurrentActivity();
    if (activity == null) return;
    activity.runOnUiThread(() -> {
      try {
        int color = Color.parseColor(colorHex);
        gestureFusionColor = color;
        gestureFusionLightIcons = lightIcons;
        gestureFusionEnabled = true;
        applyGestureFusion(activity);
        installGestureFusionWatchdog(activity);
      } catch (IllegalArgumentException ignored) {
        // 色值解析失败时保持系统默认，不让主题切换把导航栏搞崩
      }
    });
  }

  /** 融合主体：edge 布局 + 透明导航栏 + 关蒙层 + 窗口底色兜底 + 手势条明暗 */
  private void applyGestureFusion(Activity activity) {
    Window window = activity.getWindow();
    if (window == null) return;
    window.setBackgroundDrawable(new ColorDrawable(gestureFusionColor));
    WindowCompat.setDecorFitsSystemWindows(window, false);
    // 不先声明「窗口自绘系统栏背景」，setNavigationBarColor 在部分 ROM / API 上会被直接忽略
    window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
    window.setNavigationBarColor(Color.TRANSPARENT);
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      window.setNavigationBarContrastEnforced(false);
    }
    // 注：手势导航下小白条本身的颜色由系统按「它下面的内容」自动决定，
    // 这里只影响三键导航的图标明暗（见 7090385839619833893 一文的实测结论）。
    new WindowInsetsControllerCompat(window, window.getDecorView())
      .setAppearanceLightNavigationBars(gestureFusionLightIcons);
  }

  /**
   * 看门狗：在每一帧「绘制前」检查 RNN 是否把窗口抢回了非 edge 模式，是则当场抢回并取消这一帧绘制。
   *
   * 两个关键点：
   * 1. 检测信号不能用 ViewCompat.getFitsSystemWindows(decor)——WindowCompat 改的是
   *    systemUiVisibility 布局标志 / Window 内部标志，从不写 View 的 fitsSystemWindows 属性，
   *    那个判断永远为 false（这正是看门狗此前形同虚设的原因）。
   *    改盯 RNN 每次 applyOptions 必做的那件事：setNavigationBarBackgroundColor
   *    会把 window.navigationBarColor 写成不透明主题色。我们一旦是透明就说明被抢了。
   *    （API<30 再加一道 LAYOUT_HIDE_NAVIGATION 标志判断，覆盖只改布局不改色的情况。）
   * 2. 用 OnPreDraw 而不是 OnGlobalLayout：后者在 layout 之后、draw 之前，此时错误布局
   *    已经算好，救回来也只能下一帧生效，这一帧错误状态照样会上屏。
   *    OnPreDraw 回调里返回 false 可以取消本帧绘制——错误状态一帧都不会被画出来，
   *    代价只是跳过一帧（约 16ms 的画面静止），肉眼不可见。
   */
  private void installGestureFusionWatchdog(Activity activity) {
    View decor = activity.getWindow().getDecorView();
    // 同一 decor 只挂一次；Activity 重建后 decor 变了，重挂到新 decor
    if (gestureFusionDecor == decor) return;
    gestureFusionDecor = decor;
    decor.getViewTreeObserver().addOnPreDrawListener(() -> {
      if (!gestureFusionEnabled) return true;
      if (!decor.isAttachedToWindow()) return true;
      Window window = activity.getWindow();
      if (window == null) return true;
      boolean colorReset = window.getNavigationBarColor() != Color.TRANSPARENT;
      boolean layoutReset = Build.VERSION.SDK_INT < Build.VERSION_CODES.R
        && (decor.getSystemUiVisibility() & View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION) == 0;
      if (!colorReset && !layoutReset) return true;
      applyGestureFusion(activity);
      return false; // 取消本帧绘制，等下一帧带着正确状态再画
    });
  }

  /**
   * 底部导航栏（含手势条区域）的 inset 高度，单位 dp。
   * JS 侧据此给 TabBar / Sheet 补底部留白，避免内容被手势条压住。
   */
  @ReactMethod
  public void getNavigationBarHeight(Promise promise) {
    Activity activity = reactContext.getCurrentActivity();
    if (activity == null) {
      promise.resolve(0);
      return;
    }
    activity.runOnUiThread(() -> {
      try {
        Window window = activity.getWindow();
        WindowInsetsCompat insets = window == null
          ? null
          : ViewCompat.getRootWindowInsets(window.getDecorView());
        int px = insets == null
          ? 0
          : insets.getInsets(WindowInsetsCompat.Type.navigationBars()).bottom;
        float density = activity.getResources().getDisplayMetrics().density;
        promise.resolve(px / density);
      } catch (Exception e) {
        promise.resolve(0);
      }
    });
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

  /**
   * 读图片尺寸（按 EXIF 方向归正后的宽高）。
   * 头像裁剪界面要靠它把屏幕上的圆窗换算成源图像素坐标，故不能直接用 RN 的 Image.getSize——后者不含 EXIF 旋转。
   */
  @ReactMethod
  public void getImageSize(final String path, final Promise promise) {
    new Thread(() -> {
      try {
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        BitmapFactory.decodeFile(path, bounds);
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
          promise.reject("E_IMAGE", "cannot decode image: " + path);
          return;
        }
        boolean swapped = isOrientationSwapped(readExifOrientation(path));
        WritableMap result = Arguments.createMap();
        result.putInt("width", swapped ? bounds.outHeight : bounds.outWidth);
        result.putInt("height", swapped ? bounds.outWidth : bounds.outHeight);
        promise.resolve(result);
      } catch (Exception e) {
        promise.reject("E_IMAGE", e);
      }
    }).start();
  }

  /**
   * 方形裁剪 + 旋转归正 + 缩放到 outSize，并以 JPEG 落盘到 dest。
   * x / y / size 为 EXIF 归正后源图像素坐标下的方形裁剪区；裁剪区会按源图边界钳位。
   * 缩放在解码时用 inSampleSize 先降采样，保证内存里只留比输出略大的位图。
   */
  @ReactMethod
  public void cropImage(
    final String src,
    final String dest,
    final double x,
    final double y,
    final double size,
    final int outSize,
    final int quality,
    final Promise promise
  ) {
    new Thread(() -> {
      Bitmap decoded = null;
      Bitmap upright = null;
      Bitmap cropped = null;
      Bitmap scaled = null;
      try {
        if (size <= 0) {
          promise.reject("E_CROP", "invalid crop size: " + size);
          return;
        }
        int out = Math.max(16, outSize);
        int q = Math.min(100, Math.max(1, quality));

        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        BitmapFactory.decodeFile(src, bounds);
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
          promise.reject("E_CROP", "cannot decode image: " + src);
          return;
        }

        // 2 的幂降采样：先保证裁剪区（size / sample）不小于输出尺寸，避免先放大再缩小；
        // 再按整图解码上限抬采样——小裁剪区 + 超大原图时，只按裁剪区选采样会把整图解出来导致 OOM
        int sample = 1;
        while (size / (sample * 2) >= out) sample *= 2;
        int maxDim = Math.max(bounds.outWidth, bounds.outHeight);
        while (maxDim / sample > MAX_DECODE_DIM) sample *= 2;

        BitmapFactory.Options options = new BitmapFactory.Options();
        options.inSampleSize = sample;
        options.inPreferredConfig = Bitmap.Config.ARGB_8888;
        decoded = BitmapFactory.decodeFile(src, options);
        if (decoded == null) {
          promise.reject("E_CROP", "decode failed: " + src);
          return;
        }

        int orientation = readExifOrientation(src);
        upright = applyExifOrientation(decoded, orientation);

        // 归正后整图尺寸与解码后实际尺寸的比例，用来把源坐标换算到解码位图上
        boolean swapped = isOrientationSwapped(orientation);
        int fullWidth = swapped ? bounds.outHeight : bounds.outWidth;
        int fullHeight = swapped ? bounds.outWidth : bounds.outHeight;
        int decodedWidth = upright.getWidth();
        int decodedHeight = upright.getHeight();
        double ratioX = (double) decodedWidth / fullWidth;
        double ratioY = (double) decodedHeight / fullHeight;
        double ratio = Math.min(ratioX, ratioY);

        int side = Math.max(1, Math.min((int) Math.round(size * ratio), Math.min(decodedWidth, decodedHeight)));
        int left = Math.max(0, Math.min((int) Math.round(x * ratioX), decodedWidth - side));
        int top = Math.max(0, Math.min((int) Math.round(y * ratioY), decodedHeight - side));

        cropped = Bitmap.createBitmap(upright, left, top, side, side);
        scaled = Bitmap.createScaledBitmap(cropped, out, out, true);

        File destFile = new File(dest);
        File parent = destFile.getParentFile();
        if (parent != null && !parent.exists()) parent.mkdirs();
        FileOutputStream fos = new FileOutputStream(destFile);
        boolean ok;
        try {
          ok = scaled.compress(Bitmap.CompressFormat.JPEG, q, fos);
          fos.flush();
        } finally {
          fos.close();
        }
        if (!ok) {
          destFile.delete();
          promise.reject("E_CROP", "compress failed: " + dest);
          return;
        }
        promise.resolve(null);
      } catch (Exception e) {
        promise.reject("E_CROP", e);
      } finally {
        // 逐层释放，注意 createScaledBitmap 在尺寸相同时可能直接返回源对象
        if (scaled != null && scaled != cropped && scaled != upright && scaled != decoded) scaled.recycle();
        if (cropped != null && cropped != upright && cropped != decoded) cropped.recycle();
        if (upright != null && upright != decoded) upright.recycle();
        if (decoded != null && !decoded.isRecycled()) decoded.recycle();
      }
    }).start();
  }

  /** 读 EXIF 方向；读不到按正常方向处理 */
  private static int readExifOrientation(String path) {
    try {
      ExifInterface exif = new ExifInterface(path);
      return exif.getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL);
    } catch (Exception e) {
      return ExifInterface.ORIENTATION_NORMAL;
    }
  }

  /** 90/270 度转置方向会交换宽高 */
  private static boolean isOrientationSwapped(int orientation) {
    return orientation == ExifInterface.ORIENTATION_TRANSPOSE
      || orientation == ExifInterface.ORIENTATION_ROTATE_90
      || orientation == ExifInterface.ORIENTATION_TRANSVERSE
      || orientation == ExifInterface.ORIENTATION_ROTATE_270;
  }

  /** 按 EXIF 方向把位图转正（含镜像）；正常方向直接返回原对象 */
  private static Bitmap applyExifOrientation(Bitmap bitmap, int orientation) {
    Matrix matrix = new Matrix();
    switch (orientation) {
      case ExifInterface.ORIENTATION_FLIP_HORIZONTAL:
        matrix.setScale(-1, 1);
        break;
      case ExifInterface.ORIENTATION_ROTATE_180:
        matrix.setRotate(180);
        break;
      case ExifInterface.ORIENTATION_FLIP_VERTICAL:
        matrix.setScale(1, -1);
        break;
      case ExifInterface.ORIENTATION_TRANSPOSE:
        matrix.setRotate(90);
        matrix.postScale(-1, 1);
        break;
      case ExifInterface.ORIENTATION_ROTATE_90:
        matrix.setRotate(90);
        break;
      case ExifInterface.ORIENTATION_TRANSVERSE:
        matrix.setRotate(-90);
        matrix.postScale(-1, 1);
        break;
      case ExifInterface.ORIENTATION_ROTATE_270:
        matrix.setRotate(-90);
        break;
      default:
        return bitmap;
    }
    try {
      Bitmap rotated = Bitmap.createBitmap(bitmap, 0, 0, bitmap.getWidth(), bitmap.getHeight(), matrix, true);
      return rotated != null ? rotated : bitmap;
    } catch (Exception e) {
      return bitmap;
    }
  }
}

