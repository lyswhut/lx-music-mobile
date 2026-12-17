package cn.toside.music.mobile.utils;

import android.view.MotionEvent;
import android.view.ViewConfiguration;

import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.views.view.ReactViewGroup;
import com.facebook.react.views.view.ReactViewManager;

// Keep ViewPager2 from cancelling the child gesture before its axis is known.
public final class LXGestureAxisManager extends ReactViewManager {
  private final boolean vertical;

  public LXGestureAxisManager(boolean vertical) {
    this.vertical = vertical;
  }

  @Override
  public String getName() {
    return vertical ? "LXVerticalDrag" : "LXHorizontalRail";
  }

  @Override
  public ReactViewGroup createViewInstance(ThemedReactContext context) {
    return new ReactViewGroup(context) {
      private final int slop = ViewConfiguration.get(context).getScaledTouchSlop();
      private float startX;
      private float startY;
      private boolean deciding;

      @Override
      public boolean dispatchTouchEvent(MotionEvent event) {
        switch (event.getActionMasked()) {
          case MotionEvent.ACTION_DOWN:
            startX = event.getX();
            startY = event.getY();
            deciding = true;
            getParent().requestDisallowInterceptTouchEvent(true);
            break;
          case MotionEvent.ACTION_MOVE:
            if (!deciding) break;
            float dx = Math.abs(event.getX() - startX);
            float dy = Math.abs(event.getY() - startY);
            if (Math.max(dx, dy) < slop) break;
            deciding = false;
            if (vertical ? dy < dx * 1.25f : dy > dx) {
              getParent().requestDisallowInterceptTouchEvent(false);
            }
            break;
        }
        return super.dispatchTouchEvent(event);
      }
    };
  }
}
