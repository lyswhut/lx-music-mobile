package cn.toside.music.mobile.utils;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.view.Choreographer;
import android.view.View;

import androidx.annotation.NonNull;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.ReactContext;
import com.facebook.react.common.MapBuilder;
import com.facebook.react.uimanager.PointerEvents;
import com.facebook.react.uimanager.ReactPointerEventsView;
import com.facebook.react.uimanager.SimpleViewManager;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.annotations.ReactProp;
import com.facebook.react.uimanager.events.RCTEventEmitter;

import java.util.Map;
import java.util.Random;

/**
 * Native 60fps photorealistic snowdrift accumulation + physics shake-off view.
 * Renders an organic 1D heightfield snowbank resting ON TOP of a card's rounded
 * upper edge, delicate corner frost needles inside the card bezel, incoming
 * flakes that physically deposit snow, and a realistic clump/powder shake-off.
 */
public final class LXSnowCapViewManager extends SimpleViewManager<LXSnowCapViewManager.SnowCapView> {

  @NonNull
  @Override
  public String getName() {
    return "LXSnowCapView";
  }

  @NonNull
  @Override
  protected SnowCapView createViewInstance(@NonNull ThemedReactContext context) {
    return new SnowCapView(context);
  }

  @ReactProp(name = "active", defaultBoolean = true)
  public void setActive(SnowCapView view, boolean active) {
    view.setActive(active);
  }

  @ReactProp(name = "dark", defaultBoolean = true)
  public void setDark(SnowCapView view, boolean dark) {
    view.setDark(dark);
  }

  @ReactProp(name = "reduced", defaultBoolean = false)
  public void setReduced(SnowCapView view, boolean reduced) {
    view.setReduced(reduced);
  }

  @ReactProp(name = "radius", defaultFloat = 20f)
  public void setRadius(SnowCapView view, float radiusDp) {
    view.setCornerRadiusDp(radiusDp);
  }

  @ReactProp(name = "overhang", defaultFloat = 22f)
  public void setOverhang(SnowCapView view, float overhangDp) {
    view.setOverhangDp(overhangDp);
  }

  @ReactProp(name = "shakeToken", defaultInt = 0)
  public void setShakeToken(SnowCapView view, int token) {
    view.onShakeToken(token);
  }

  @Override
  public Map<String, Object> getExportedCustomDirectEventTypeConstants() {
    return MapBuilder.of("topSnowShake", MapBuilder.of("registrationName", "onSnowShake"));
  }

  static final class SnowCapView extends View implements Choreographer.FrameCallback, ReactPointerEventsView {
    private static final int COLS = 136;
    private static final int INCOMING_COUNT = 22;
    private static final int MAX_BURST = 96;
    private static final float HOLD_FULL_SEC = 7.5f;
    private static final float SHAKE_SEC = 1.4f;
    private static final float COOLDOWN_SEC = 2.6f;

    private final float density;
    private final Random rng = new Random();

    // 1D heightfield in px (0..maxHeightPx)
    private final float[] heights = new float[COLS];
    private final float[] roughness = new float[COLS];
    private final float[] nextHeights = new float[COLS];

    // Incoming snow specks floating above the card and depositing onto the ridge
    private final float[] inX = new float[INCOMING_COUNT];
    private final float[] inY = new float[INCOMING_COUNT];
    private final float[] inVx = new float[INCOMING_COUNT];
    private final float[] inVy = new float[INCOMING_COUNT];
    private final float[] inR = new float[INCOMING_COUNT];
    private final float[] inAlpha = new float[INCOMING_COUNT];

    // Shake-off physics snow clumps & powder
    private final float[] pX = new float[MAX_BURST];
    private final float[] pY = new float[MAX_BURST];
    private final float[] pVx = new float[MAX_BURST];
    private final float[] pVy = new float[MAX_BURST];
    private final float[] pSize = new float[MAX_BURST];
    private final float[] pLife = new float[MAX_BURST];
    private final float[] pMaxLife = new float[MAX_BURST];
    private final boolean[] pChunk = new boolean[MAX_BURST];
    private int burstCount = 0;

    // Pre-generated fern-like frost crystals & fine rime dust inside upper corners
    private static final int NEEDLES = 22;
    private static final int FROST_DUST = 28;
    private final float[] needleAngle = new float[NEEDLES];
    private final float[] needleLen = new float[NEEDLES];
    private final float[] needlePos = new float[NEEDLES];
    private final float[] needleBranch1 = new float[NEEDLES];
    private final float[] needleBranch2 = new float[NEEDLES];
    private final float[] dustX = new float[FROST_DUST];
    private final float[] dustY = new float[FROST_DUST];
    private final float[] dustR = new float[FROST_DUST];
    private final float[] dustAlpha = new float[FROST_DUST];

    private final Paint bodyPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint rimPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint contactPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint flakePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint frostPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint frostGlowPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint frostMistPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint frostTopPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint chunkShadePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private RadialGradient leftMistShader;
    private RadialGradient rightMistShader;

    private final Path snowPath = new Path();
    private final Path crestPath = new Path();
    private final Path cardClipPath = new Path();
    private final RectF cardRect = new RectF();

    private boolean active = true;
    private boolean dark = true;
    private boolean reduced = false;
    private boolean running = false;
    private boolean initialized = false;
    private int lastShakeToken = 0;

    private float cornerRadiusPx;
    private float overhangPx;
    private float maxSnowPx;

    // State machine: 0 = accumulating, 1 = full hold, 2 = shaking off, 3 = cooldown
    private int phase = 0;
    private float phaseTime = 0f;
    private float snowProgress = 0f; // 0..1 average fill
    private long lastFrameNs = 0L;

    SnowCapView(Context context) {
      super(context);
      density = context.getResources().getDisplayMetrics().density;
      cornerRadiusPx = 20f * density;
      overhangPx = 22f * density;
      maxSnowPx = 12.5f * density;

      bodyPaint.setStyle(Paint.Style.FILL);
      rimPaint.setStyle(Paint.Style.STROKE);
      rimPaint.setStrokeCap(Paint.Cap.ROUND);
      rimPaint.setStrokeJoin(Paint.Join.ROUND);
      rimPaint.setStrokeWidth(1.25f * density);

      contactPaint.setStyle(Paint.Style.STROKE);
      contactPaint.setStrokeWidth(1.2f * density);

      flakePaint.setStyle(Paint.Style.FILL);
      chunkShadePaint.setStyle(Paint.Style.FILL);

      frostPaint.setStyle(Paint.Style.STROKE);
      frostPaint.setStrokeCap(Paint.Cap.ROUND);
      frostPaint.setStrokeWidth(0.95f * density);

      frostGlowPaint.setStyle(Paint.Style.STROKE);
      frostGlowPaint.setStrokeCap(Paint.Cap.ROUND);
      frostGlowPaint.setStrokeWidth(2.4f * density);

      frostMistPaint.setStyle(Paint.Style.FILL);
      frostTopPaint.setStyle(Paint.Style.FILL);

      initFrostNeedles();
      regenerateRoughness();
      updatePaints();
    }

    private void initFrostNeedles() {
      for (int i = 0; i < NEEDLES; i++) {
        needlePos[i] = 0.04f + (i / (float) NEEDLES) * 0.92f;
        needleAngle[i] = 22f + rng.nextFloat() * 72f;
        // Longer, more dramatic crystals right at the corner curves
        float cornerBoost = i < 9 ? 1.25f : 0.85f;
        needleLen[i] = (8.5f + rng.nextFloat() * 17.5f) * cornerBoost * density;
        needleBranch1[i] = 0.34f + rng.nextFloat() * 0.22f;
        needleBranch2[i] = 0.64f + rng.nextFloat() * 0.2f;
      }
      for (int i = 0; i < FROST_DUST; i++) {
        // Concentrated near the corner edges with organic scatter inward
        float u = rng.nextFloat();
        float v = rng.nextFloat();
        dustX[i] = (u * u) * 2.7f;
        dustY[i] = (v * v) * 2.3f;
        dustR[i] = (0.55f + rng.nextFloat() * 1.15f) * density;
        dustAlpha[i] = 0.35f + rng.nextFloat() * 0.65f;
      }
    }

    private void regenerateRoughness() {
      // Multi-frequency organic wind-blown ridge modulation (0.72 .. 1.18)
      float p1 = rng.nextFloat() * 6.283f;
      float p2 = rng.nextFloat() * 6.283f;
      float p3 = rng.nextFloat() * 6.283f;
      float p4 = rng.nextFloat() * 6.283f;
      for (int i = 0; i < COLS; i++) {
        float u = i / (float) (COLS - 1);
        float wave =
          0.16f * (float) Math.sin(u * 13.5f + p1) +
          0.12f * (float) Math.sin(u * 29.0f + p2) +
          0.08f * (float) Math.sin(u * 57.0f + p3) +
          0.05f * (float) Math.sin(u * 112.0f + p4);
        roughness[i] = Math.max(0.62f, Math.min(1.22f, 0.94f + wave));
      }
    }

    private void updatePaints() {
      float topY = Math.max(0f, overhangPx - maxSnowPx - 2f * density);
      float botY = overhangPx + 3f * density;
      int[] colors = dark
        ? new int[]{0xFFFFFFFF, 0xFFE8F1FC, 0xFFD2E2F5}
        : new int[]{0xFFFFFFFF, 0xFFEAF3FC, 0xFFCDE0F4};
      bodyPaint.setShader(new LinearGradient(0f, topY, 0f, botY, colors, new float[]{0f, 0.42f, 1f}, Shader.TileMode.CLAMP));
      rimPaint.setColor(0xFFFFFFFF);
      contactPaint.setColor(dark ? 0x44000000 : 0x2A5B82AC);
      chunkShadePaint.setColor(dark ? 0xFFD5E5F8 : 0xFFC5DCF2);
      frostTopPaint.setShader(new LinearGradient(
        0f, overhangPx, 0f, overhangPx + 11f * density,
        dark ? new int[]{0x58DDF0FF, 0x1CC2E0FA, 0x00C2E0FA} : new int[]{0x66FFFFFF, 0x26B5D6F4, 0x00B5D6F4},
        new float[]{0f, 0.45f, 1f},
        Shader.TileMode.CLAMP
      ));
      updateCornerMistShaders(getWidth());
    }

    private void updateCornerMistShaders(float w) {
      if (w <= 0f) return;
      float r = Math.min(cornerRadiusPx, w * 0.35f);
      float mistR = Math.max(1f, r * 2.55f);
      int rgb = dark ? 0x00CBE4FF : 0x00EBF5FF;
      int peak = dark ? 104 : 120;
      int mid = dark ? 44 : 52;
      leftMistShader = new RadialGradient(
        r * 0.15f, overhangPx + r * 0.22f, mistR * 0.78f,
        new int[]{(Math.round(peak * 0.78f) << 24) | rgb, (Math.round(mid * 0.78f) << 24) | rgb, rgb},
        new float[]{0f, 0.48f, 1f},
        Shader.TileMode.CLAMP
      );
      rightMistShader = new RadialGradient(
        w - r * 0.15f, overhangPx + r * 0.22f, mistR,
        new int[]{(peak << 24) | rgb, (mid << 24) | rgb, rgb},
        new float[]{0f, 0.48f, 1f},
        Shader.TileMode.CLAMP
      );
    }

    void setActive(boolean active) {
      if (this.active == active) return;
      this.active = active;
      syncLoop();
    }

    void setDark(boolean dark) {
      if (this.dark == dark) return;
      this.dark = dark;
      updatePaints();
      invalidate();
    }

    void setReduced(boolean reduced) {
      if (this.reduced == reduced) return;
      this.reduced = reduced;
      if (reduced && getWidth() > 0) {
        populateStaticDrift();
      }
      syncLoop();
      invalidate();
    }

    void setCornerRadiusDp(float dp) {
      cornerRadiusPx = Math.max(4f, dp) * density;
      invalidate();
    }

    void setOverhangDp(float dp) {
      overhangPx = Math.max(12f, dp) * density;
      updatePaints();
      invalidate();
    }

    void onShakeToken(int token) {
      if (token == lastShakeToken) return;
      lastShakeToken = token;
      if (!reduced && getWidth() > 0 && snowProgress > 0.08f && phase != 2) {
        triggerShake(false);
      }
    }

    private void emitShakeEvent() {
      if (getContext() instanceof ReactContext) {
        ((ReactContext) getContext())
          .getJSModule(RCTEventEmitter.class)
          .receiveEvent(getId(), "topSnowShake", Arguments.createMap());
      }
    }

    private void populateStaticDrift() {
      float w = getWidth();
      if (w <= 0f) return;
      for (int i = 0; i < COLS; i++) {
        float x = (i / (float) (COLS - 1)) * w;
        heights[i] = maxSnowPx * 0.52f * roughness[i] * shoulderEnvelope(x, w);
      }
      snowProgress = 0.52f;
      burstCount = 0;
    }

    private void resetIncoming(int w) {
      for (int i = 0; i < INCOMING_COUNT; i++) {
        respawnFlake(i, w, true);
      }
    }

    private void respawnFlake(int i, float w, boolean randomY) {
      inX[i] = rng.nextFloat() * Math.max(1f, w);
      inY[i] = randomY ? rng.nextFloat() * overhangPx : -rng.nextFloat() * 14f * density;
      inVx[i] = (rng.nextFloat() - 0.5f) * 14f * density;
      inVy[i] = (14f + rng.nextFloat() * 20f) * density;
      inR[i] = (0.9f + rng.nextFloat() * 1.45f) * density;
      inAlpha[i] = 0.35f + rng.nextFloat() * 0.55f;
    }

    /**
     * Smoothly tapers snow depth to 0 along the left and right curved card corners
     * so snow hugs the bezel naturally like real accumulated snow.
     */
    private float shoulderEnvelope(float x, float w) {
      float r = Math.min(cornerRadiusPx, w * 0.35f);
      float inset = r * 0.22f;
      float ramp = r * 1.15f;
      if (x <= inset || x >= w - inset) return 0f;
      if (x < inset + ramp) {
        float t = (x - inset) / ramp;
        return t * t * (3f - 2f * t);
      }
      if (x > w - inset - ramp) {
        float t = (w - inset - x) / ramp;
        return t * t * (3f - 2f * t);
      }
      return 1f;
    }

    /**
     * Y coordinate of the card's outer rounded top edge at horizontal position x.
     */
    private float cardEdgeY(float x, float w) {
      float r = Math.min(cornerRadiusPx, w * 0.45f);
      if (x < r) {
        float dx = r - x;
        float dy = (float) Math.sqrt(Math.max(0f, r * r - dx * dx));
        return overhangPx + (r - dy);
      }
      if (x > w - r) {
        float dx = x - (w - r);
        float dy = (float) Math.sqrt(Math.max(0f, r * r - dx * dx));
        return overhangPx + (r - dy);
      }
      return overhangPx;
    }

    private void depositAt(float x, float amount, float w) {
      if (w <= 0f) return;
      float colF = (x / w) * (COLS - 1);
      int c = Math.max(0, Math.min(COLS - 1, Math.round(colF)));
      for (int offset = -2; offset <= 2; offset++) {
        int idx = c + offset;
        if (idx < 0 || idx >= COLS) continue;
        float weight = offset == 0 ? 1.0f : (Math.abs(offset) == 1 ? 0.62f : 0.24f);
        float colX = (idx / (float) (COLS - 1)) * w;
        float env = shoulderEnvelope(colX, w);
        float cap = maxSnowPx * roughness[idx] * env;
        if (cap <= 0.1f) continue;
        heights[idx] = Math.min(cap, heights[idx] + amount * weight * env);
      }
    }

    private void relaxSnow(float w) {
      // Gentle snow-avalanche smoothing keeps micro-cragginess while avoiding spikes
      float maxDiff = 0.85f * density;
      System.arraycopy(heights, 0, nextHeights, 0, COLS);
      for (int i = 1; i < COLS - 1; i++) {
        float leftDiff = heights[i] - heights[i - 1];
        float rightDiff = heights[i] - heights[i + 1];
        if (leftDiff > maxDiff) {
          float move = (leftDiff - maxDiff) * 0.28f;
          nextHeights[i] -= move;
          nextHeights[i - 1] += move;
        }
        if (rightDiff > maxDiff) {
          float move = (rightDiff - maxDiff) * 0.28f;
          nextHeights[i] -= move;
          nextHeights[i + 1] += move;
        }
      }
      for (int i = 0; i < COLS; i++) {
        float colX = (i / (float) (COLS - 1)) * w;
        float cap = maxSnowPx * roughness[i] * shoulderEnvelope(colX, w);
        heights[i] = Math.max(0f, Math.min(cap, nextHeights[i]));
      }
    }

    private void triggerShake(boolean emit) {
      float w = getWidth();
      if (w <= 0f) return;
      phase = 2;
      phaseTime = 0f;
      burstCount = 0;

      // Spawn real snow clumps and fine powder directly from populated heightfield columns
      for (int i = 0; i < MAX_BURST; i++) {
        int col = 3 + rng.nextInt(COLS - 6);
        float h = heights[col];
        if (h < 0.8f * density) continue;
        float x = (col / (float) (COLS - 1)) * w;
        float baseY = cardEdgeY(x, w);
        boolean isChunk = (i % 4 == 0);
        pX[burstCount] = x + (rng.nextFloat() - 0.5f) * 4f * density;
        pY[burstCount] = baseY - rng.nextFloat() * h;
        // Outward + slight upward flick as the card shivers, then gravity takes over
        float sideBias = ((x / w) - 0.5f) * 34f * density;
        pVx[burstCount] = sideBias + (rng.nextFloat() - 0.5f) * (isChunk ? 56f : 78f) * density;
        pVy[burstCount] = -(14f + rng.nextFloat() * (isChunk ? 26f : 38f)) * density;
        pSize[burstCount] = (isChunk ? (2.2f + rng.nextFloat() * 2.4f) : (0.9f + rng.nextFloat() * 1.4f)) * density;
        pLife[burstCount] = 0f;
        pMaxLife[burstCount] = isChunk ? (0.65f + rng.nextFloat() * 0.45f) : (0.75f + rng.nextFloat() * 0.55f);
        pChunk[burstCount] = isChunk;
        burstCount++;
      }

      if (emit) emitShakeEvent();
    }

    @Override
    protected void onSizeChanged(int w, int h, int oldw, int oldh) {
      super.onSizeChanged(w, h, oldw, oldh);
      if (w > 0 && !initialized) {
        initialized = true;
        resetIncoming(w);
        if (reduced) {
          populateStaticDrift();
        } else {
          // Seed a very faint starter dusting (~4%) so snow accumulates unhurriedly
          for (int i = 0; i < COLS; i++) {
            float x = (i / (float) (COLS - 1)) * w;
            heights[i] = maxSnowPx * 0.04f * roughness[i] * shoulderEnvelope(x, w);
          }
          snowProgress = 0.04f;
        }
      }
      updatePaints();
    }

    @Override
    public PointerEvents getPointerEvents() {
      // The separate snow lip handles shakes. Let taps through the artwork to the card.
      return PointerEvents.NONE;
    }

    @Override
    protected void onAttachedToWindow() {
      super.onAttachedToWindow();
      syncLoop();
    }

    @Override
    protected void onDetachedFromWindow() {
      super.onDetachedFromWindow();
      stopLoop();
    }

    private void syncLoop() {
      if (active && !reduced && isAttachedToWindow()) {
        if (!running) {
          running = true;
          lastFrameNs = 0L;
          Choreographer.getInstance().postFrameCallback(this);
        }
      } else {
        stopLoop();
      }
    }

    private void stopLoop() {
      if (running) {
        running = false;
        Choreographer.getInstance().removeFrameCallback(this);
      }
    }

    @Override
    public void doFrame(long frameTimeNanos) {
      if (!running) return;
      float dt = lastFrameNs == 0L ? 0.016f : (frameTimeNanos - lastFrameNs) / 1_000_000_000f;
      lastFrameNs = frameTimeNanos;
      if (dt > 0.05f) dt = 0.05f;

      step(dt);
      invalidate();
      Choreographer.getInstance().postFrameCallback(this);
    }

    private void step(float dt) {
      float w = getWidth();
      if (w <= 0f) return;

      // 1. Update incoming ambient flakes above the roofline
      for (int i = 0; i < INCOMING_COUNT; i++) {
        inX[i] += inVx[i] * dt;
        inY[i] += inVy[i] * dt;
        if (inX[i] < 0f) inX[i] += w;
        if (inX[i] > w) inX[i] -= w;

        int col = Math.max(0, Math.min(COLS - 1, Math.round((inX[i] / w) * (COLS - 1))));
        float surfaceY = cardEdgeY(inX[i], w) - heights[col];
        if (inY[i] >= surfaceY) {
          if (phase == 0) {
            depositAt(inX[i], (0.22f + rng.nextFloat() * 0.24f) * density, w);
          }
          respawnFlake(i, w, false);
        }
      }

      // 2. State machine
      if (phase == 0) {
        // Unhurried, realistic accumulation (~65-75 seconds to reach full snowpack)
        float rx = rng.nextFloat() * w;
        depositAt(rx, 0.145f * density * (dt / 0.016f), w);
        relaxSnow(w);

        // Compute average fill across inner 70% of width
        int start = (int) (COLS * 0.15f);
        int end = (int) (COLS * 0.85f);
        float sum = 0f;
        float capSum = 0f;
        for (int i = start; i < end; i++) {
          float colX = (i / (float) (COLS - 1)) * w;
          sum += heights[i];
          capSum += maxSnowPx * roughness[i] * shoulderEnvelope(colX, w);
        }
        snowProgress = capSum > 0f ? Math.min(1f, sum / capSum) : 0f;
        if (snowProgress >= 0.91f) {
          phase = 1;
          phaseTime = 0f;
        }
      } else if (phase == 1) {
        phaseTime += dt;
        if (phaseTime >= HOLD_FULL_SEC) {
          triggerShake(true);
        }
      } else if (phase == 2) {
        phaseTime += dt;
        // Rapidly slough remaining heightfield down as snow gets shaken off
        float decay = Math.max(0f, 1f - dt * 6.8f);
        for (int i = 0; i < COLS; i++) {
          heights[i] *= decay;
          if (heights[i] < 0.08f) heights[i] = 0f;
        }
        snowProgress = Math.max(0f, snowProgress * decay);

        // Advance burst physics particles
        float gravity = 195f * density;
        for (int i = 0; i < burstCount; i++) {
          pLife[i] += dt;
          if (pLife[i] >= pMaxLife[i]) continue;
          float drag = pChunk[i] ? 0.985f : 0.955f;
          pVx[i] *= (float) Math.pow(drag, dt * 60f);
          pVy[i] += (pChunk[i] ? gravity : gravity * 0.48f) * dt;
          pX[i] += pVx[i] * dt;
          pY[i] += pVy[i] * dt;
        }

        if (phaseTime >= SHAKE_SEC) {
          phase = 3;
          phaseTime = 0f;
          burstCount = 0;
          for (int i = 0; i < COLS; i++) heights[i] = 0f;
          snowProgress = 0f;
          regenerateRoughness();
        }
      } else {
        phaseTime += dt;
        if (phaseTime >= COOLDOWN_SEC) {
          phase = 0;
          phaseTime = 0f;
        }
      }
    }

    @Override
    protected void onDraw(@NonNull Canvas canvas) {
      super.onDraw(canvas);
      float w = getWidth();
      float h = getHeight();
      if (w <= 0f || h <= 0f) return;

      // 1. Draw subtle incoming snow specks above the roofline
      if (!reduced) {
        for (int i = 0; i < INCOMING_COUNT; i++) {
          int col = Math.max(0, Math.min(COLS - 1, Math.round((inX[i] / w) * (COLS - 1))));
          float surfaceY = cardEdgeY(inX[i], w) - heights[col];
          if (inY[i] > surfaceY) continue;
          int baseColor = dark ? 0xFFFFFFFF : 0xFF8BB5E0;
          int a = Math.max(0, Math.min(255, Math.round(inAlpha[i] * (dark ? 195f : 155f))));
          flakePaint.setColor((a << 24) | (baseColor & 0x00FFFFFF));
          canvas.drawCircle(inX[i], inY[i], inR[i], flakePaint);
        }
      }

      // 2. Draw icy frost glaze, corner crystals & rime dust inside upper corners
      if (snowProgress > 0.08f) {
        float frostStrength = Math.min(1f, (snowProgress - 0.08f) / 0.62f);
        drawCornerFrost(canvas, w, h, frostStrength);
      }

      // 3. Draw accumulated heightfield snowbank resting ON TOP of the card bezel
      float shakeX = 0f;
      if (phase == 2 && phaseTime < 0.45f) {
        shakeX = (float) (Math.sin(phaseTime * 42.0) * Math.exp(-phaseTime * 5.5) * 5.5 * density);
      }

      if (snowProgress > 0.005f) {
        snowPath.reset();
        crestPath.reset();
        boolean started = false;
        int firstNonZero = -1;
        int lastNonZero = -1;
        for (int i = 0; i < COLS; i++) {
          if (heights[i] > 0.15f) {
            if (firstNonZero == -1) firstNonZero = i;
            lastNonZero = i;
          }
        }
        if (firstNonZero >= 0 && lastNonZero > firstNonZero) {
          int startIdx = Math.max(0, firstNonZero - 1);
          int endIdx = Math.min(COLS - 1, lastNonZero + 1);
          for (int i = startIdx; i <= endIdx; i++) {
            float x = (i / (float) (COLS - 1)) * w;
            float topY = cardEdgeY(x, w) - heights[i];
            if (!started) {
              snowPath.moveTo(x, cardEdgeY(x, w) + 0.5f * density);
              snowPath.lineTo(x, topY);
              crestPath.moveTo(x, topY);
              started = true;
            } else {
              float prevX = ((i - 1) / (float) (COLS - 1)) * w;
              float prevTopY = cardEdgeY(prevX, w) - heights[i - 1];
              float midX = (prevX + x) * 0.5f;
              float midY = (prevTopY + topY) * 0.5f;
              snowPath.quadTo(prevX, prevTopY, midX, midY);
              crestPath.quadTo(prevX, prevTopY, midX, midY);
            }
          }
          float endX = (endIdx / (float) (COLS - 1)) * w;
          float endTopY = cardEdgeY(endX, w) - heights[endIdx];
          snowPath.lineTo(endX, endTopY);
          crestPath.lineTo(endX, endTopY);

          // Trace back along the exact rounded card edge so the snow hugs the bezel with zero gap
          for (int i = endIdx; i >= startIdx; i--) {
            float x = (i / (float) (COLS - 1)) * w;
            snowPath.lineTo(x, cardEdgeY(x, w) + 0.6f * density);
          }
          snowPath.close();

          canvas.save();
          canvas.translate(shakeX, 0f);
          canvas.drawPath(snowPath, bodyPaint);
          canvas.drawPath(crestPath, rimPaint);
          // Subtle bottom contact shadow along card edge
          canvas.drawLine(
            Math.max(cornerRadiusPx * 0.6f, (startIdx / (float) (COLS - 1)) * w),
            overhangPx + 0.8f * density,
            Math.min(w - cornerRadiusPx * 0.6f, endX),
            overhangPx + 0.8f * density,
            contactPaint
          );
          canvas.restore();
        }
      }

      // 4. Draw falling shaken-off snow clumps & fine powder particles
      if (phase == 2 && burstCount > 0) {
        for (int i = 0; i < burstCount; i++) {
          if (pLife[i] >= pMaxLife[i]) continue;
          float t = pLife[i] / pMaxLife[i];
          float alpha = t < 0.15f ? (t / 0.15f) : (1f - (t - 0.15f) / 0.85f);
          int a = Math.max(0, Math.min(255, Math.round(alpha * (pChunk[i] ? 240f : 195f))));
          if (pChunk[i]) {
            chunkShadePaint.setAlpha(a);
            canvas.drawCircle(pX[i], pY[i] + 0.6f * density, pSize[i], chunkShadePaint);
            flakePaint.setColor((a << 24) | 0x00FFFFFF);
            canvas.drawCircle(pX[i], pY[i], pSize[i] * 0.86f, flakePaint);
          } else {
            int c = dark ? 0x00F4FAFF : 0x00CFE4F8;
            flakePaint.setColor((a << 24) | c);
            canvas.drawCircle(pX[i], pY[i], pSize[i], flakePaint);
          }
        }
      }
    }

    private void drawCornerFrost(Canvas canvas, float w, float h, float strength) {
      float r = Math.min(cornerRadiusPx, w * 0.35f);
      cardRect.set(0f, overhangPx, w, h + r);
      cardClipPath.reset();
      cardClipPath.addRoundRect(cardRect, r, r, Path.Direction.CW);

      canvas.save();
      canvas.clipPath(cardClipPath);

      // A. Subtle frosted ice glaze along the top inner glass rim
      frostTopPaint.setAlpha(Math.round(strength * 235f));
      canvas.drawRect(0f, overhangPx, w, overhangPx + 11f * density, frostTopPaint);

      // B. Soft radial corner frost mist on both upper corners (cached shaders, zero per-frame alloc)
      float mistR = r * 2.55f;
      int mistAlpha = Math.round(strength * 255f);
      if (leftMistShader != null) {
        frostMistPaint.setShader(leftMistShader);
        frostMistPaint.setAlpha(mistAlpha);
        canvas.drawCircle(r * 0.15f, overhangPx + r * 0.22f, mistR * 0.78f, frostMistPaint);
      }
      if (rightMistShader != null) {
        frostMistPaint.setShader(rightMistShader);
        frostMistPaint.setAlpha(mistAlpha);
        canvas.drawCircle(w - r * 0.15f, overhangPx + r * 0.22f, mistR, frostMistPaint);
      }

      // C. Crisp dual-pass fern frost crystals (soft glacial halo + bright crystalline needle)
      int glowAlpha = Math.round(strength * (dark ? 72f : 62f));
      int needleAlpha = Math.round(strength * (dark ? 178f : 156f));
      frostGlowPaint.setColor(Color.argb(glowAlpha, 154, 206, 250));
      frostPaint.setColor(dark ? Color.argb(needleAlpha, 236, 247, 255) : Color.argb(needleAlpha, 255, 255, 255));

      for (int side = 0; side < 2; side++) {
        boolean right = side == 1;
        float sideScale = right ? 1.08f : 0.78f;
        for (int i = 0; i < NEEDLES; i++) {
          float frac = needlePos[i];
          float x0 = right ? (w - frac * r * 2.45f) : (frac * r * 2.15f);
          float y0 = cardEdgeY(x0, w) + 0.4f * density;
          float angleRad = (float) Math.toRadians(right ? (180f - needleAngle[i]) : needleAngle[i]);
          float len = needleLen[i] * (0.38f + 0.62f * strength) * sideScale;
          float x1 = x0 + (float) Math.cos(angleRad) * len;
          float y1 = y0 + (float) Math.sin(angleRad) * len;

          canvas.drawLine(x0, y0, x1, y1, frostGlowPaint);
          canvas.drawLine(x0, y0, x1, y1, frostPaint);

          // Two symmetric pairs of delicate frost barbs along each crystal spine
          float[] tPoints = {needleBranch1[i], needleBranch2[i]};
          float[] bScales = {0.38f, 0.28f};
          for (int b = 0; b < 2; b++) {
            float bx = x0 + (x1 - x0) * tPoints[b];
            float by = y0 + (y1 - y0) * tPoints[b];
            float bLen = len * bScales[b];
            float aPlus = angleRad + 0.62f;
            float aMinus = angleRad - 0.62f;
            canvas.drawLine(bx, by, bx + (float) Math.cos(aPlus) * bLen, by + (float) Math.sin(aPlus) * bLen, frostPaint);
            canvas.drawLine(bx, by, bx + (float) Math.cos(aMinus) * bLen, by + (float) Math.sin(aMinus) * bLen, frostPaint);
          }
        }

        // D. Fine crystalline frost dust scattered near the corners
        for (int i = 0; i < FROST_DUST; i++) {
          float dx = dustX[i] * r * sideScale;
          float dy = dustY[i] * r * sideScale;
          float px = right ? (w - dx) : dx;
          float py = overhangPx + dy;
          int a = Math.max(0, Math.min(255, Math.round(strength * dustAlpha[i] * (dark ? 150f : 135f))));
          flakePaint.setColor(Color.argb(a, 232, 245, 255));
          canvas.drawCircle(px, py, dustR[i], flakePaint);
        }
      }
      canvas.restore();
    }
  }
}
