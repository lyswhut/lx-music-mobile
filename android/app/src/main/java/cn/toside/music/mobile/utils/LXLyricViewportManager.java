package cn.toside.music.mobile.utils;

import com.facebook.react.uimanager.PixelUtil;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.views.view.ReactViewGroup;
import com.facebook.react.views.view.ReactViewManager;

// The list extends behind the controls. Fade at the moving clip edge instead
// of the stationary bottom of the scroll view.
public final class LXLyricViewportManager extends ReactViewManager {
  @Override
  public String getName() {
    return "LXLyricViewport";
  }

  @Override
  public ReactViewGroup createViewInstance(ThemedReactContext context) {
    ReactViewGroup viewport = new ReactViewGroup(context) {
      @Override
      protected float getBottomFadingEdgeStrength() {
        return 1f;
      }
    };
    viewport.setWillNotDraw(false);
    viewport.setVerticalFadingEdgeEnabled(true);
    viewport.setFadingEdgeLength(Math.round(PixelUtil.toPixelFromDIP(40)));
    return viewport;
  }
}
