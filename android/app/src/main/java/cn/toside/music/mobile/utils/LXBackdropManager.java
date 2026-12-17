package cn.toside.music.mobile.utils;

import android.graphics.Canvas;
import android.graphics.Rect;
import android.graphics.RenderNode;
import android.view.View;
import android.view.ViewParent;

import androidx.annotation.NonNull;
import androidx.annotation.RequiresApi;

import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.views.view.ReactViewGroup;
import com.facebook.react.views.view.ReactViewManager;

import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.Iterator;

@RequiresApi(29)
public final class LXBackdropManager extends ReactViewManager {
  @Override
  public String getName() {
    return "LXBackdrop";
  }

  @Override
  public ReactViewGroup createViewInstance(ThemedReactContext context) {
    return new Layer(context);
  }

  // Like AndroidLiquidGlass's LayerBackdrop, share one display list with the
  // lenses and push real-time invalidations to subscribed sibling GlassViews
  // whenever descendants scroll or animate, without causing redraw loops.
  static final class Layer extends ReactViewGroup {
    final RenderNode content = new RenderNode("LX backdrop");
    private final ArrayList<WeakReference<View>> listeners = new ArrayList<>();
    private final Rect visibleRect = new Rect();
    private boolean dirty = true;

    Layer(ThemedReactContext context) {
      super(context);
    }

    void addListener(View lens) {
      for (Iterator<WeakReference<View>> it = listeners.iterator(); it.hasNext(); ) {
        View existing = it.next().get();
        if (existing == null) it.remove();
        else if (existing == lens) return;
      }
      listeners.add(new WeakReference<>(lens));
    }

    void removeListener(View lens) {
      for (Iterator<WeakReference<View>> it = listeners.iterator(); it.hasNext(); ) {
        View existing = it.next().get();
        if (existing == null || existing == lens) it.remove();
      }
    }

    private void notifyListeners() {
      if (listeners.isEmpty()) return;
      for (Iterator<WeakReference<View>> it = listeners.iterator(); it.hasNext(); ) {
        View lens = it.next().get();
        if (lens == null) {
          it.remove();
        } else if (lens.isAttachedToWindow() && lens.isShown() && lens.getGlobalVisibleRect(visibleRect)) {
          lens.postInvalidateOnAnimation();
        }
      }
    }

    @Override
    public void onDescendantInvalidated(@NonNull View child, @NonNull View target) {
      dirty = true;
      super.onDescendantInvalidated(child, target);
    }

    @SuppressWarnings("deprecation")
    @Override
    public ViewParent invalidateChildInParent(int[] location, Rect dirtyRect) {
      dirty = true;
      return super.invalidateChildInParent(location, dirtyRect);
    }

    @Override
    public void invalidate() {
      dirty = true;
      super.invalidate();
    }

    @Override
    protected void onSizeChanged(int w, int h, int oldw, int oldh) {
      dirty = true;
      super.onSizeChanged(w, h, oldw, oldh);
    }

    @Override
    protected void dispatchDraw(Canvas canvas) {
      if (!canvas.isHardwareAccelerated() || getWidth() == 0 || getHeight() == 0) {
        super.dispatchDraw(canvas);
        return;
      }
      boolean needsRecord = dirty || !content.hasDisplayList();
      if (needsRecord) {
        dirty = false;
        content.setPosition(0, 0, getWidth(), getHeight());
        Canvas recording = content.beginRecording();
        try {
          super.dispatchDraw(recording);
        } finally {
          content.endRecording();
        }
      }
      canvas.drawRenderNode(content);
      if (needsRecord) {
        notifyListeners();
      }
    }

    @Override
    public void onDetachedFromWindow() {
      content.discardDisplayList();
      dirty = true;
      super.onDetachedFromWindow();
    }
  }
}
