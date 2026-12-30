package cn.toside.music.mobile.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.RadialGradient;
import android.graphics.Shader;
import android.net.Uri;
import android.os.Build;
import android.util.Log;
import android.widget.RemoteViews;

import androidx.core.graphics.ColorUtils;

import java.io.BufferedInputStream;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import java.net.URLConnection;
import java.util.Arrays;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import cn.toside.music.mobile.MainActivity;
import cn.toside.music.mobile.R;

public abstract class MusicWidgetProvider extends AppWidgetProvider {
  public static final String ACTION_PREV = "cn.toside.music.mobile.widget.ACTION_PREV";
  public static final String ACTION_PLAY_PAUSE = "cn.toside.music.mobile.widget.ACTION_PLAY_PAUSE";
  public static final String ACTION_NEXT = "cn.toside.music.mobile.widget.ACTION_NEXT";
  public static final String ACTION_FAVORITE = "cn.toside.music.mobile.widget.ACTION_FAVORITE";

  private static final int FLAGS = PendingIntent.FLAG_UPDATE_CURRENT
      | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
  private static final int ART_SIZE = 192;
  private static final ExecutorService artworkExecutor = Executors.newSingleThreadExecutor();
  private static volatile String artworkUrl;
  private static WidgetArtwork artwork;

  static SharedPreferences preferences(Context context) {
    return context.getSharedPreferences("lx_music_widget", Context.MODE_PRIVATE);
  }

  private static Intent openApp(Context context) {
    return new Intent(context, MainActivity.class)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
  }

  @Override
  public void onReceive(Context context, Intent intent) {
    String action = intent.getAction();
    String command;
    if (ACTION_PREV.equals(action)) command = "prev";
    else if (ACTION_PLAY_PAUSE.equals(action)) command = "playPause";
    else if (ACTION_NEXT.equals(action)) command = "next";
    else if (ACTION_FAVORITE.equals(action)) command = "favorite";
    else {
      super.onReceive(context, intent);
      return;
    }
    if (WidgetModule.dispatchAction(command)) return;
    preferences(context).edit()
        .putString("pendingAction", command)
        .putLong("pendingActionAt", System.currentTimeMillis())
        .apply();
    context.startActivity(openApp(context));
  }

  @Override
  public void onUpdate(Context context, AppWidgetManager manager, int[] appWidgetIds) {
    updateWidgets(context.getApplicationContext(), this);
  }

  static synchronized void updateWidgets(Context context, MusicWidgetProvider receiver) {
    SharedPreferences state = preferences(context);
    String url = state.getString("picUrl", "");
    boolean changed = !url.equals(artworkUrl);
    if (changed) {
      artworkUrl = url;
      artwork = null;
    }
    if (!render(context, state, receiver != null || changed)) {
      // A later first widget must still request the saved cover.
      artworkUrl = null;
      return;
    }
    if (!changed || url.isEmpty()) return;

    // Keep an update broadcast alive while the first cover loads after a reboot.
    PendingResult pending = receiver == null ? null : receiver.goAsync();
    artworkExecutor.execute(() -> {
      try {
        if (!url.equals(artworkUrl)) return;
        Bitmap bitmap = loadArtwork(context, url);
        int[] colors = dominantColors(bitmap, 1);
        if (colors.length == 0) return;
        WidgetArtwork loaded = new WidgetArtwork(bitmap, colors[0]);
        synchronized (MusicWidgetProvider.class) {
          if (!url.equals(artworkUrl) || !url.equals(state.getString("picUrl", ""))) return;
          artwork = loaded;
          render(context, state, true);
        }
      } catch (IOException | SecurityException e) {
        // Keep the note placeholder, including on subsequent lyric updates.
        Log.w("MusicWidget", "Cannot load cover", e);
      } finally {
        if (pending != null) pending.finish();
      }
    });
  }

  private static boolean render(Context context, SharedPreferences state, boolean full) {
    AppWidgetManager manager = AppWidgetManager.getInstance(context);
    int[] small = manager.getAppWidgetIds(new ComponentName(context, MusicWidgetSmallProvider.class));
    int[] large = manager.getAppWidgetIds(new ComponentName(context, MusicWidgetLargeProvider.class));
    if (small.length > 0) updateViews(context, manager, small, state, false, full);
    if (large.length > 0) updateViews(context, manager, large, state, true, full);
    return small.length > 0 || large.length > 0;
  }

  private static void updateViews(Context context, AppWidgetManager manager, int[] ids,
                                  SharedPreferences state, boolean large, boolean full) {
    RemoteViews views = new RemoteViews(context.getPackageName(),
        large ? R.layout.widget_music_large : R.layout.widget_music_small);
    String title = state.getString("title", "");
    String singer = state.getString("singer", "");
    String lyric = state.getString("lyric", "");
    boolean playing = state.getBoolean("isPlay", false);
    boolean light = artwork != null && artwork.light;
    int foreground = light ? 0xFF171925 : Color.WHITE;
    views.setTextViewText(R.id.widget_title, title.isEmpty() ? context.getString(R.string.app_name) : title);
    views.setTextViewText(R.id.widget_singer, large || lyric.isEmpty() ? singer : lyric);
    views.setImageViewResource(R.id.widget_play_pause, playing ? R.drawable.ic_widget_pause : R.drawable.ic_widget_play);
    views.setContentDescription(R.id.widget_play_pause, context.getString(playing ? R.string.widget_pause : R.string.widget_play));
    if (large) {
      boolean favorite = state.getBoolean("isFavorite", false);
      views.setTextViewText(R.id.widget_lyric, lyric);
      views.setImageViewResource(R.id.widget_favorite, favorite ? R.drawable.ic_widget_fav_filled : R.drawable.ic_widget_fav);
      views.setContentDescription(R.id.widget_favorite, context.getString(favorite ? R.string.widget_unfavorite : R.string.widget_favorite));
      views.setInt(R.id.widget_favorite, "setColorFilter", favorite ? (light ? 0xFF971442 : 0xFFFFACC4) : foreground);
    }

    // The launcher retains the cover and pending intents between line changes.
    if (!full) {
      manager.partiallyUpdateAppWidget(ids, views);
      return;
    }
    views.setTextColor(R.id.widget_title, foreground);
    views.setTextColor(R.id.widget_singer, ColorUtils.setAlphaComponent(foreground, 204));
    if (large) views.setTextColor(R.id.widget_lyric, ColorUtils.setAlphaComponent(foreground, 230));
    views.setInt(R.id.widget_prev, "setColorFilter", foreground);
    views.setInt(R.id.widget_play_pause, "setColorFilter", foreground);
    views.setInt(R.id.widget_next, "setColorFilter", foreground);
    int padding = artwork == null ? Math.round((large ? 18 : 12) * context.getResources().getDisplayMetrics().density) : 0;
    views.setViewPadding(R.id.widget_art, padding, padding, padding, padding);
    if (artwork == null) {
      views.setImageViewResource(R.id.widget_background, R.drawable.widget_glass_bg);
      views.setImageViewResource(R.id.widget_art, R.drawable.ic_widget_note);
    } else {
      views.setImageViewBitmap(R.id.widget_background, large ? artwork.large : artwork.small);
      views.setImageViewBitmap(R.id.widget_art, artwork.cover);
    }

    PendingIntent launch = PendingIntent.getActivity(context, 0, openApp(context), FLAGS);
    views.setOnClickPendingIntent(R.id.widget_art, launch);
    views.setOnClickPendingIntent(R.id.widget_title, launch);
    Class<?> provider = large ? MusicWidgetLargeProvider.class : MusicWidgetSmallProvider.class;
    views.setOnClickPendingIntent(R.id.widget_prev, button(context, provider, ACTION_PREV));
    views.setOnClickPendingIntent(R.id.widget_play_pause, button(context, provider, ACTION_PLAY_PAUSE));
    views.setOnClickPendingIntent(R.id.widget_next, button(context, provider, ACTION_NEXT));
    if (large) views.setOnClickPendingIntent(R.id.widget_favorite, button(context, provider, ACTION_FAVORITE));
    manager.updateAppWidget(ids, views);
  }

  private static PendingIntent button(Context context, Class<?> provider, String action) {
    Intent intent = new Intent(context, provider).setAction(action);
    return PendingIntent.getBroadcast(context, 0, intent, FLAGS);
  }

  private static final class WidgetArtwork {
    final Bitmap cover;
    final Bitmap small;
    final Bitmap large;
    final boolean light;

    WidgetArtwork(Bitmap cover, int color) {
      this.cover = cover;
      light = ColorUtils.calculateLuminance(color) > 0.35;
      int base = light ? 0xFFF6F7FA : 0xFF12141D;
      int edge = ColorUtils.blendARGB(base, color, 0.16f);
      int glow = ColorUtils.blendARGB(base, color, 0.52f);
      small = background(72, edge, glow);
      large = background(152, edge, glow);
    }

    // RemoteViews stretches these compact bitmaps to the launcher's actual cell size.
    private static Bitmap background(int height, int edge, int glow) {
      int width = 320;
      Bitmap bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
      Canvas canvas = new Canvas(bitmap);
      Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
      paint.setShader(new RadialGradient(50, 12, 226, glow, edge, Shader.TileMode.CLAMP));
      paint.setAlpha(238);
      canvas.drawRoundRect(0, 0, width, height, 24, 24, paint);
      paint.setShader(new RadialGradient(width - 22, height, 140, glow, edge, Shader.TileMode.CLAMP));
      paint.setAlpha(86);
      canvas.drawRoundRect(0, 0, width, height, 24, 24, paint);
      paint.setShader(null);
      paint.setStyle(Paint.Style.STROKE);
      paint.setStrokeWidth(1);
      paint.setColor(0x55FFFFFF);
      canvas.drawRoundRect(0.5f, 0.5f, width - 0.5f, height - 0.5f, 24, 24, paint);
      return bitmap;
    }
  }

  // Rank quantized RGB buckets by area, keeping the average of each distinct shade.
  public static int[] dominantColors(Bitmap bitmap, int limit) {
    int[][] bins = new int[512][4];
    int[] row = new int[bitmap.getWidth()];
    for (int y = 0; y < bitmap.getHeight(); y += 6) {
      bitmap.getPixels(row, 0, row.length, 0, y, row.length, 1);
      for (int x = 0; x < row.length; x += 6) {
        int pixel = row[x];
        if (Color.alpha(pixel) < 128) continue;
        int r = Color.red(pixel), g = Color.green(pixel), b = Color.blue(pixel);
        int[] bin = bins[(r / 32 * 8 + g / 32) * 8 + b / 32];
        bin[0]++;
        bin[1] += r;
        bin[2] += g;
        bin[3] += b;
      }
    }
    Arrays.sort(bins, (a, b) -> Integer.compare(b[0], a[0]));
    int[] colors = new int[limit];
    int count = 0;
    nextShade:
    for (int[] bin : bins) {
      if (bin[0] == 0 || count == limit) break;
      int r = bin[1] / bin[0], g = bin[2] / bin[0], b = bin[3] / bin[0];
      for (int i = 0; i < count; i++) {
        int dr = r - Color.red(colors[i]), dg = g - Color.green(colors[i]), db = b - Color.blue(colors[i]);
        if (dr * dr + dg * dg + db * db < 56 * 56) continue nextShade;
      }
      colors[count++] = Color.rgb(r, g, b);
    }
    return Arrays.copyOf(colors, count);
  }

  private static InputStream openArtwork(Context context, String url) throws IOException {
    if (url.startsWith("/")) return new FileInputStream(url);
    Uri uri = Uri.parse(url);
    if ("http".equals(uri.getScheme()) || "https".equals(uri.getScheme())) {
      URLConnection connection = new URL(url).openConnection();
      connection.setConnectTimeout(3000);
      connection.setReadTimeout(4000);
      return connection.getInputStream();
    }
    if ("file".equals(uri.getScheme())) {
      String path = uri.getPath();
      if (path == null || !path.startsWith("/")) throw new IOException("Invalid cover path");
      return new FileInputStream(path);
    }
    if (!"content".equals(uri.getScheme()) || uri.getAuthority() == null) throw new IOException("Unsupported cover URI");
    InputStream stream = context.getContentResolver().openInputStream(uri);
    if (stream == null) throw new IOException("Cover provider unavailable");
    return stream;
  }

  public static Bitmap loadArtwork(Context context, String url) throws IOException {
    Bitmap decoded;
    try (BufferedInputStream stream = new BufferedInputStream(openArtwork(context, url))) {
      // Read dimensions and decode from the same request, even on API 21.
      stream.mark(1024 * 1024);
      BitmapFactory.Options options = new BitmapFactory.Options();
      options.inJustDecodeBounds = true;
      BitmapFactory.decodeStream(stream, null, options);
      if (options.outWidth <= 0 || options.outHeight <= 0) throw new IOException("Invalid cover dimensions");
      stream.reset();
      options.inJustDecodeBounds = false;
      options.inSampleSize = 1;
      int longest = Math.max(options.outWidth, options.outHeight);
      while (longest / options.inSampleSize > ART_SIZE * 2) options.inSampleSize *= 2;
      decoded = BitmapFactory.decodeStream(stream, null, options);
    }
    if (decoded == null) throw new IOException("Invalid cover image");
    // Crop directly into the rounded target, without scaling a wide image in full.
    float scale = (float) ART_SIZE / Math.min(decoded.getWidth(), decoded.getHeight());
    Matrix crop = new Matrix();
    crop.setScale(scale, scale);
    crop.postTranslate((ART_SIZE - decoded.getWidth() * scale) / 2, (ART_SIZE - decoded.getHeight() * scale) / 2);
    BitmapShader shader = new BitmapShader(decoded, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP);
    shader.setLocalMatrix(crop);
    Bitmap rounded = Bitmap.createBitmap(ART_SIZE, ART_SIZE, Bitmap.Config.ARGB_8888);
    Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
    paint.setShader(shader);
    new Canvas(rounded).drawRoundRect(0, 0, ART_SIZE, ART_SIZE, 40, 40, paint);
    decoded.recycle();
    return rounded;
  }
}
