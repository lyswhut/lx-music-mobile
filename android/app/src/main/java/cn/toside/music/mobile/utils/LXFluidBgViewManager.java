package cn.toside.music.mobile.utils;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RuntimeShader;
import android.util.Log;
import android.view.Choreographer;
import android.view.View;

import androidx.annotation.RequiresApi;
import androidx.core.graphics.ColorUtils;

import com.facebook.react.bridge.UiThreadUtil;
import com.facebook.react.uimanager.SimpleViewManager;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.annotations.ReactProp;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Objects;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import cn.toside.music.mobile.R;
import cn.toside.music.mobile.widget.MusicWidgetProvider;

@RequiresApi(33)
public final class LXFluidBgViewManager extends SimpleViewManager<LXFluidBgViewManager.FluidView> {
  private String source;

  @Override
  public String getName() {
    return "LXFluidBgView";
  }

  @Override
  protected FluidView createViewInstance(ThemedReactContext context) {
    if (source == null) {
      try (InputStream stream = context.getResources().openRawResource(R.raw.lx_fluid_bg)) {
        source = new String(stream.readAllBytes(), StandardCharsets.UTF_8);
      } catch (IOException e) {
        throw new IllegalStateException("Cannot read LX fluid shader", e);
      }
    }
    return new FluidView(context, source);
  }

  @ReactProp(name = "picUrl")
  public void setPicUrl(FluidView view, String url) {
    if (Objects.equals(view.picUrl, url)) return;
    view.picUrl = url;
    if (view.isAttachedToWindow()) view.loadColors();
  }

  @ReactProp(name = "playing")
  public void setPlaying(FluidView view, boolean playing) {
    view.playing = playing;
    view.updateAnimation();
  }

  @ReactProp(name = "dark")
  public void setDark(FluidView view, boolean dark) {
    view.dark = dark;
    view.updatePalette();
  }

  static final class FluidView extends View implements Choreographer.FrameCallback {
    private static final ExecutorService LOADER = Executors.newFixedThreadPool(2);
    private static final int[] DEFAULT_COLORS = {0xffc34c78, 0xff7065a3, 0xff5478a7, 0xff554869};
    private static final String[] CORNERS = {"topLeft", "topRight", "bottomLeft", "bottomRight"};
    private static final float[] DARK_LIGHTNESS = {0.26f, 0.15f, 0.21f, 0.11f};
    private static final float[] LIGHT_LIGHTNESS = {0.80f, 0.90f, 0.85f, 0.94f};
    private final RuntimeShader shader;
    private final Paint paint = new Paint();
    private final Choreographer clock = Choreographer.getInstance();
    private final int[] from = new int[4];
    private final int[] current = new int[4];
    private final int[] target = new int[4];
    private int[] colors = DEFAULT_COLORS;
    private String picUrl;
    private volatile int request;
    private boolean dark;
    private boolean playing;
    private boolean visible;
    private boolean animating;
    private boolean framePosted;
    private long lastFrame;
    private float phase;
    private float transition;

    FluidView(Context context, String source) {
      super(context);
      shader = new RuntimeShader(source);
      shader.setFloatUniform("phase", 0f);
      paint.setShader(shader);
      setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
      updatePalette();
    }

    @Override
    protected void onAttachedToWindow() {
      super.onAttachedToWindow();
      loadColors();
    }

    @Override
    protected void onDetachedFromWindow() {
      request++;
      visible = false;
      updateAnimation();
      super.onDetachedFromWindow();
    }

    private void loadColors() {
      int id = ++request;
      String url = picUrl;
      if (url == null || url.isEmpty()) {
        colors = DEFAULT_COLORS;
        updatePalette();
        return;
      }
      Context context = getContext().getApplicationContext();
      LOADER.execute(() -> {
        if (id != request) return;
        int[] palette = readColors(context, url);
        UiThreadUtil.runOnUiThread(() -> {
          if (id != request) return;
          colors = palette.length == 0 ? DEFAULT_COLORS : palette;
          updatePalette();
        });
      });
    }

    private static int[] readColors(Context context, String url) {
      try {
        Bitmap cover = MusicWidgetProvider.loadArtwork(context, url);
        int[] palette = MusicWidgetProvider.dominantColors(cover, 4);
        cover.recycle();
        return palette;
      } catch (IOException | SecurityException e) {
        Log.w("LXFluidBg", "Cannot load cover, using theme colors", e);
        return DEFAULT_COLORS;
      }
    }

    private void updatePalette() {
      float[] hsl = new float[3];
      for (int i = 0; i < target.length; i++) {
        from[i] = current[i];
        ColorUtils.colorToHSL(colors[i % colors.length], hsl);
        // Give monochrome covers a cool undertone, and separate repeated swatches.
        if (hsl[1] < 0.08f || hsl[2] < 0.04f || hsl[2] > 0.96f) {
          hsl[0] = 218f + 9f * i;
          hsl[1] = 0.20f;
        } else {
          if (i >= colors.length) hsl[0] = (hsl[0] + 17f * i) % 360f;
          hsl[1] = Math.min(0.62f, 0.20f + hsl[1] * 0.48f);
        }
        hsl[2] = (dark ? DARK_LIGHTNESS : LIGHT_LIGHTNESS)[i];
        target[i] = ColorUtils.HSLToColor(hsl);
      }
      transition = 0;
      if (!animating) blendPalette(1f);
    }

    private void blendPalette(float progress) {
      transition = progress;
      float amount = progress * progress * (3f - 2f * progress);
      for (int i = 0; i < current.length; i++) {
        current[i] = ColorUtils.blendARGB(from[i], target[i], amount);
        shader.setColorUniform(CORNERS[i], current[i]);
      }
      invalidate();
    }

    @Override
    public void onVisibilityAggregated(boolean isVisible) {
      super.onVisibilityAggregated(isVisible);
      visible = isVisible;
      updateAnimation();
    }

    @Override
    protected void onSizeChanged(int w, int h, int oldW, int oldH) {
      shader.setFloatUniform("size", w, h);
      updateAnimation();
    }

    private void updateAnimation() {
      boolean run = playing && visible && getWidth() > 0 && getHeight() > 0;
      if (run == animating) return;
      animating = run;
      if (run) {
        lastFrame = 0;
        invalidate();
      } else {
        clock.removeFrameCallback(this);
        framePosted = false;
        if (transition < 1f) blendPalette(1f);
      }
    }

    @Override
    public void doFrame(long frameTimeNanos) {
      framePosted = false;
      if (!animating) return;
      float seconds = lastFrame == 0 ? 0f : Math.min(0.1f, (frameTimeNanos - lastFrame) * 1e-9f);
      lastFrame = frameTimeNanos;
      phase = (phase + seconds * 0.1f) % (float) (2 * Math.PI);
      shader.setFloatUniform("phase", phase);
      if (transition < 1f) blendPalette(Math.min(1f, transition + seconds / 0.72f));
      else invalidate();
    }

    @Override
    protected void onDraw(Canvas canvas) {
      canvas.drawPaint(paint);
      // A clipped view stops drawing even if its visibility flag is still VISIBLE.
      if (animating && !framePosted) {
        framePosted = true;
        clock.postFrameCallbackDelayed(this, 30);
      }
    }
  }
}
