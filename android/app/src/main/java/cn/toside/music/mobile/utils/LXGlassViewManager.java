package cn.toside.music.mobile.utils;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Outline;
import android.graphics.Paint;
import android.graphics.RenderEffect;
import android.graphics.RenderNode;
import android.graphics.RuntimeShader;
import android.graphics.Shader;
import android.os.Build;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewOutlineProvider;

import androidx.annotation.RequiresApi;

import com.facebook.react.uimanager.PixelUtil;
import com.facebook.react.uimanager.PointerEvents;
import com.facebook.react.uimanager.ReactPointerEventsView;
import com.facebook.react.uimanager.SimpleViewManager;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.annotations.ReactProp;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.stream.Collectors;

import cn.toside.music.mobile.R;

@RequiresApi(31)
public final class LXGlassViewManager extends SimpleViewManager<LXGlassViewManager.GlassView> {
  private String source;

  @Override
  public String getName() {
    return "LXGlassView";
  }

  @Override
  protected GlassView createViewInstance(ThemedReactContext context) {
    if (Build.VERSION.SDK_INT >= 33 && source == null) {
      try (BufferedReader reader = new BufferedReader(new InputStreamReader(
          context.getResources().openRawResource(R.raw.lx_glass), StandardCharsets.UTF_8))) {
        source = reader.lines().collect(Collectors.joining("\n"));
      } catch (IOException error) {
        throw new IllegalStateException("Cannot read LX glass shader", error);
      }
    }
    return new GlassView(context, source);
  }

  @ReactProp(name = "radius")
  public void setRadius(GlassView view, float radius) {
    view.radius = PixelUtil.toPixelFromDIP(radius);
    view.lensDirty = true;
  }

  @ReactProp(name = "dark")
  public void setDark(GlassView view, boolean dark) {
    view.dark = dark;
    view.lensDirty = true;
  }

  @ReactProp(name = "onArtwork")
  public void setOnArtwork(GlassView view, boolean onArtwork) {
    view.onArtwork = onArtwork;
    view.lensDirty = true;
  }

  @ReactProp(name = "live")
  public void setLive(GlassView view, boolean live) {
    if (view.live == live) return;
    view.live = live;
    view.backdropDirty = true;
    view.lensDirty = true;
  }

  @ReactProp(name = "variant")
  public void setVariant(GlassView view, String variant) {
    view.variant = variant != null ? variant : "dock";
    view.lensDirty = true;
  }

  @ReactProp(name = "pressed")
  public void setPressedState(GlassView view, boolean pressed) {
    view.pressedGlow = pressed ? 1f : 0f;
    view.lensDirty = true;
  }

  @ReactProp(name = "quality")
  public void setQuality(GlassView view, String quality) {
    String next = quality != null ? quality : "high";
    if (view.quality.equals(next)) return;
    view.quality = next;
    view.backdropDirty = true;
    view.lensDirty = true;
  }

  @Override
  protected void onAfterUpdateTransaction(GlassView view) {
    super.onAfterUpdateTransaction(view);
    if (!view.lensDirty) return;
    view.lensDirty = false;
    if (view.backdropDirty && view.isAttachedToWindow()) view.subscribeToBackdrop();
    view.updateLens();
  }

  static final class GlassView extends View implements ReactPointerEventsView {
    private final Object shaderObj; // RuntimeShader on API 33+, null on API 31-32
    private final RenderNode lens = new RenderNode("LX glass");
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint strokePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final int[] from = new int[2];
    private final int[] to = new int[2];
    private final float dp;
    private LXBackdropManager.Layer subscribedLayer;
    private boolean backdropDirty;
    private boolean lensDirty;
    private int veilAlpha;
    private float radius;
    private boolean dark;
    private boolean onArtwork;
    private boolean live;
    private String variant = "dock";
    private String quality = "high";
    private float pressedGlow;

    GlassView(Context context, String source) {
      super(context);
      dp = PixelUtil.toPixelFromDIP(1f);
      if (Build.VERSION.SDK_INT >= 33 && source != null) {
        RuntimeShader rt = new RuntimeShader(source);
        rt.setFloatUniform("dp", dp);
        shaderObj = rt;
      } else {
        shaderObj = null;
      }
      strokePaint.setStyle(Paint.Style.STROKE);
      strokePaint.setStrokeWidth(Math.max(1f, dp * 0.9f));
      setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
      setOutlineProvider(new ViewOutlineProvider() {
        @Override
        public void getOutline(View view, Outline outline) {
          float clamped = Math.min(radius, Math.min(getWidth(), getHeight()) * 0.5f);
          outline.setRoundRect(0, 0, getWidth(), getHeight(), clamped);
        }
      });
      setClipToOutline(true);
    }

    @Override
    public PointerEvents getPointerEvents() {
      return PointerEvents.NONE;
    }

    @Override
    protected void onSizeChanged(int w, int h, int oldW, int oldH) {
      updateLens();
    }

    @Override
    protected void onAttachedToWindow() {
      super.onAttachedToWindow();
      subscribeToBackdrop();
      updateLens();
    }

    @Override
    protected void onDetachedFromWindow() {
      if (subscribedLayer != null) {
        subscribedLayer.removeListener(this);
        subscribedLayer = null;
      }
      lens.discardDisplayList();
      super.onDetachedFromWindow();
    }

    private void subscribeToBackdrop() {
      backdropDirty = false;
      LXBackdropManager.Layer found = live && !"low".equals(quality) ? findBackdrop() : null;
      if (found == subscribedLayer) return;
      if (subscribedLayer != null) subscribedLayer.removeListener(this);
      subscribedLayer = found;
      if (subscribedLayer != null) subscribedLayer.addListener(this);
    }

    void updateLens() {
      invalidateOutline();
      invalidate();
      int w = getWidth();
      int h = getHeight();
      if (subscribedLayer == null) {
        lens.setRenderEffect(null);
        return;
      }
      if (w == 0 || h == 0) return;

      boolean effectiveDark = dark || onArtwork;
      float blurDp;
      float tintAmount;
      float refractionHeightDp;
      float refractionAmountDp;
      float depthEffect;
      float dispersion;
      float vibrancy;
      float highlight;

      switch (variant) {
        case "lens":
          // Moving liquid pill inside tab dock: crystalline lens with vivid refraction & dispersion
          blurDp = 6f;
          tintAmount = effectiveDark ? 0.29f : 0.34f;
          refractionHeightDp = 18f;
          refractionAmountDp = 24f;
          depthEffect = 0.24f;
          dispersion = 0.95f;
          vibrancy = 1.60f;
          highlight = 1.15f;
          break;
        case "sheet":
          // Floating modal sheet: lush smooth frost + subtle rim refraction
          blurDp = 18f;
          tintAmount = effectiveDark ? 0.72f : 0.74f;
          refractionHeightDp = 16f;
          refractionAmountDp = 14f;
          depthEffect = 0.12f;
          dispersion = 0.50f;
          vibrancy = 1.45f;
          highlight = 0.92f;
          break;
        case "artwork":
          // Floating controls directly over album covers: crystal clear lens
          blurDp = 11f;
          tintAmount = 0.24f;
          refractionHeightDp = 16f;
          refractionAmountDp = 22f;
          depthEffect = 0.22f;
          dispersion = 0.92f;
          vibrancy = 1.55f;
          highlight = 1.12f;
          break;
        case "bar":
          // Floating mini player & search capsule: crisp readability + glossy liquid rim
          blurDp = 13f;
          tintAmount = effectiveDark ? 0.62f : 0.68f;
          refractionHeightDp = 17f;
          refractionAmountDp = 20f;
          depthEffect = 0.16f;
          dispersion = 0.80f;
          vibrancy = 1.52f;
          highlight = 1.05f;
          break;
        case "chip":
          // Compact glass buttons, back pills, source pickers
          blurDp = 10f;
          tintAmount = effectiveDark ? 0.45f : 0.47f;
          refractionHeightDp = 12f;
          refractionAmountDp = 16f;
          depthEffect = 0.18f;
          dispersion = 0.72f;
          vibrancy = 1.48f;
          highlight = 1.0f;
          break;
        case "dock":
        default:
          // Primary floating navigation dock & player toolbar: iconic Apple Liquid Glass
          blurDp = 12f;
          tintAmount = onArtwork ? 0.26f : effectiveDark ? 0.54f : 0.60f;
          refractionHeightDp = 18f;
          refractionAmountDp = 22f;
          depthEffect = 0.18f;
          dispersion = 0.88f;
          vibrancy = 1.55f;
          highlight = 1.08f;
          break;
      }

      if (onArtwork && !"artwork".equals(variant)) {
        tintAmount = Math.min(tintAmount, 0.28f);
        dispersion = Math.max(dispersion, 0.85f);
      }

      if ("standard".equals(quality)) {
        // Single-pass refraction + blur without 7-band chromatic dispersion
        dispersion = 0f;
        blurDp *= 0.85f;
      }

      float blurPx = dp * blurDp;
      lens.setPosition(0, 0, w, h);

      if (Build.VERSION.SDK_INT >= 33 && shaderObj instanceof RuntimeShader) {
        RuntimeShader shader = (RuntimeShader) shaderObj;
        shader.setFloatUniform("size", w, h);
        shader.setFloatUniform("radius", Math.min(radius, Math.min(w, h) * 0.5f));
        shader.setFloatUniform("dark", effectiveDark ? 1f : 0f);
        shader.setFloatUniform("tint", tintAmount);
        shader.setFloatUniform("refractionHeight", dp * refractionHeightDp);
        shader.setFloatUniform("refractionAmount", dp * refractionAmountDp);
        shader.setFloatUniform("depthEffect", depthEffect);
        shader.setFloatUniform("dispersion", dispersion);
        shader.setFloatUniform("vibrancy", vibrancy);
        shader.setFloatUniform("highlightStrength", highlight);
        shader.setFloatUniform("pressGlow", pressedGlow);
        lens.setRenderEffect(RenderEffect.createChainEffect(
            RenderEffect.createRuntimeShaderEffect(shader, "content"),
            RenderEffect.createBlurEffect(blurPx, blurPx, Shader.TileMode.CLAMP)));
      } else {
        veilAlpha = Math.round(tintAmount * 255f);
        lens.setRenderEffect(RenderEffect.createBlurEffect(blurPx, blurPx, Shader.TileMode.CLAMP));
      }
    }

    // Resolve only an earlier sibling of this branch. Sampling an ancestor
    // would record the lens inside its own input.
    private LXBackdropManager.Layer findBackdrop() {
      for (View child = this; child.getParent() instanceof ViewGroup; ) {
        ViewGroup parent = (ViewGroup) child.getParent();
        for (int i = parent.indexOfChild(child) - 1; i >= 0; i--) {
          View other = parent.getChildAt(i);
          if (other instanceof LXBackdropManager.Layer) return (LXBackdropManager.Layer) other;
        }
        child = parent;
      }
      return null;
    }

    @Override
    protected void onDraw(Canvas canvas) {
      int w = getWidth();
      int h = getHeight();
      if (w == 0 || h == 0) return;
      float clampedRadius = Math.min(radius, Math.min(w, h) * 0.5f);

      LXBackdropManager.Layer layer = canvas.isHardwareAccelerated() ? subscribedLayer : null;
      if (layer == null || !layer.content.hasDisplayList()) {
        paint.setColor(onArtwork ? 0x661a1b24 : dark ? 0xd923242b : 0xebffffff);
        canvas.drawRoundRect(0, 0, w, h, clampedRadius, clampedRadius, paint);
        strokePaint.setColor(onArtwork ? 0x55ffffff : dark ? 0x2cffffff : 0xb8ffffff);
        float halfStroke = strokePaint.getStrokeWidth() * 0.5f;
        canvas.drawRoundRect(halfStroke, halfStroke, w - halfStroke, h - halfStroke, clampedRadius, clampedRadius, strokePaint);
        return;
      }

      layer.getLocationInWindow(from);
      getLocationInWindow(to);
      Canvas recording = lens.beginRecording();
      recording.drawColor(dark ? 0xff141418 : 0xfffdfdfe);
      recording.translate(from[0] - to[0], from[1] - to[1]);
      recording.drawRenderNode(layer.content);
      lens.endRecording();
      canvas.drawRenderNode(lens);

      // For Android 12 (API 31-32) without AGSL shader, composite subtle glass veil + specular rim
      if (Build.VERSION.SDK_INT < 33) {
        paint.setColor(onArtwork ? 0xff1a1b24 : dark ? 0xff1c1d24 : 0xffffffff);
        paint.setAlpha(veilAlpha);
        canvas.drawRoundRect(0, 0, w, h, clampedRadius, clampedRadius, paint);
        strokePaint.setColor(onArtwork ? 0x66ffffff : dark ? 0x33ffffff : 0xc8ffffff);
        float halfStroke = strokePaint.getStrokeWidth() * 0.5f;
        canvas.drawRoundRect(halfStroke, halfStroke, w - halfStroke, h - halfStroke, clampedRadius, clampedRadius, strokePaint);
      }
    }
  }
}
