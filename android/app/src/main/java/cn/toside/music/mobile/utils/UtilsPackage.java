package cn.toside.music.mobile.utils;

import android.os.Build;

import com.facebook.react.ReactPackage;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.uimanager.ViewManager;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

public class UtilsPackage implements ReactPackage {

  @Override
  public List<ViewManager> createViewManagers(ReactApplicationContext reactContext) {
    List<ViewManager> managers = new ArrayList<>();
    if (Build.VERSION.SDK_INT >= 31) {
      managers.add(new LXBackdropManager());
      managers.add(new LXGlassViewManager());
    }
    if (Build.VERSION.SDK_INT >= 33) managers.add(new LXFluidBgViewManager());
    managers.add(new LXGestureAxisManager(false));
    managers.add(new LXGestureAxisManager(true));
    managers.add(new LXLyricViewportManager());
    managers.add(new LXSnowCapViewManager());
    return managers;
  }

  @Override
  public List<NativeModule> createNativeModules(ReactApplicationContext reactContext) {
    return Arrays.<NativeModule>asList(new UtilsModule(reactContext));
  }
}
