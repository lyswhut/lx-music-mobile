package cn.toside.music.mobile.system;

import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.Process;
import android.support.v4.media.MediaBrowserCompat.MediaItem;
import android.support.v4.media.MediaDescriptionCompat;
import android.support.v4.media.MediaMetadataCompat;
import android.support.v4.media.RatingCompat;
import android.support.v4.media.session.MediaSessionCompat;
import android.support.v4.media.session.PlaybackStateCompat;
import android.text.TextUtils;
import android.util.Log;

import androidx.media.MediaBrowserServiceCompat;
import androidx.media.MediaSessionManager;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import cn.toside.music.mobile.R;

public final class YuyinMediaBrowserService extends MediaBrowserServiceCompat
    implements SharedPreferences.OnSharedPreferenceChangeListener {
  private static final String ROOT = "yuyin_root";
  private static final int PAGE_SIZE = 100;
  private static final long ACTIONS = PlaybackStateCompat.ACTION_PLAY_FROM_MEDIA_ID
      | PlaybackStateCompat.ACTION_PLAY | PlaybackStateCompat.ACTION_PAUSE
      | PlaybackStateCompat.ACTION_PLAY_PAUSE | PlaybackStateCompat.ACTION_SKIP_TO_NEXT
      | PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS;

  private final Handler main = new Handler(Looper.getMainLooper());
  private final Runnable updatePlayback = this::syncPlayback;
  private final ExecutorService loader = Executors.newSingleThreadExecutor();
  private SharedPreferences library;
  private SharedPreferences playback;
  private MediaSessionCompat session;
  private Map<String, List<MediaItem>> catalog = Collections.emptyMap();

  @Override
  public void onCreate() {
    super.onCreate();
    library = getSharedPreferences("yuyin_auto_catalog", MODE_PRIVATE);
    playback = getSharedPreferences(SystemEntryModule.PREFS, MODE_PRIVATE);
    library.registerOnSharedPreferenceChangeListener(this);
    playback.registerOnSharedPreferenceChangeListener(this);
    session = new MediaSessionCompat(this, "YuyinAuto");
    session.setCallback(new AutoControls());
    session.setRatingType(RatingCompat.RATING_HEART);
    syncPlayback();
    setSessionToken(session.getSessionToken());
    refreshCatalog(false);
  }

  @Override
  public BrowserRoot onGetRoot(String clientPackageName, int clientUid, Bundle rootHints) {
    // MediaBrowserService validates the caller's package against its Binder UID.
    if (clientUid != Process.myUid()
        && !"com.google.android.projection.gearhead".equals(clientPackageName)
        && !MediaSessionManager.getSessionManager(this).isTrustedForMediaControl(getCurrentBrowserInfo())) {
      return null;
    }
    session.setActive(true);
    return new BrowserRoot(ROOT, null);
  }

  @Override
  public void onLoadChildren(String parentId, Result<List<MediaItem>> result) {
    if (ROOT.equals(parentId)) {
      result.sendResult(Arrays.asList(
          folder("favorites", getString(R.string.auto_favorites)),
          folder("daily", getString(R.string.shortcut_daily)),
          folder("recent", getString(R.string.auto_recent)),
          folder("playlists", getString(R.string.auto_playlists))));
      return;
    }
    // Queue behind the initial snapshot so a cold connection sees the saved library.
    result.detach();
    loader.execute(() -> {
      List<MediaItem> items = catalog.get(parentId);
      result.sendResult(items == null ? Collections.emptyList() : items);
    });
  }

  private static MediaItem folder(String id, String title) {
    return new MediaItem(new MediaDescriptionCompat.Builder().setMediaId(id).setTitle(title).build(),
        MediaItem.FLAG_BROWSABLE);
  }

  private static Map<String, List<MediaItem>> readCatalog(String json) throws JSONException {
    JSONObject snapshot = new JSONObject(json);
    Map<String, List<MediaItem>> result = new HashMap<>();
    for (Iterator<String> keys = snapshot.keys(); keys.hasNext();) {
      String parentId = keys.next();
      JSONArray rows = snapshot.getJSONArray(parentId);
      List<MediaItem> children = new ArrayList<>(rows.length());
      for (int i = 0; i < rows.length(); i++) {
        JSONObject row = rows.getJSONObject(i);
        String id = row.getString("mediaId");
        if (id.isEmpty()) throw new JSONException("Empty mediaId in " + parentId);
        MediaDescriptionCompat.Builder description = new MediaDescriptionCompat.Builder()
            .setMediaId(id).setTitle(row.getString("title")).setSubtitle(row.getString("subtitle"));
        String icon = row.optString("iconUri");
        if (!icon.isEmpty()) description.setIconUri(Uri.parse(icon));
        children.add(new MediaItem(description.build(), row.optBoolean("browsable")
            ? MediaItem.FLAG_BROWSABLE : MediaItem.FLAG_PLAYABLE));
      }
      if (children.size() <= PAGE_SIZE) {
        result.put(parentId, children);
        continue;
      }
      // Keep Binder responses small even for clients that do not request pagination.
      List<MediaItem> pages = new ArrayList<>();
      for (int start = 0; start < children.size(); start += PAGE_SIZE) {
        int end = Math.min(start + PAGE_SIZE, children.size());
        String pageId = "yuyin_page:" + start + ":" + parentId;
        pages.add(folder(pageId, (start + 1) + " – " + end));
        result.put(pageId, children.subList(start, end));
      }
      result.put(parentId, pages);
    }
    return result;
  }

  private void refreshCatalog(boolean notifyClients) {
    loader.execute(() -> {
      Map<String, List<MediaItem>> updated;
      try {
        updated = readCatalog(library.getString("catalog", "{}"));
      } catch (JSONException error) {
        Log.e("YuyinAuto", "Invalid catalog, keeping the previous snapshot", error);
        return;
      }
      Map<String, List<MediaItem>> previous = catalog;
      catalog = updated;
      if (!notifyClients) return;
      Set<String> parents = new HashSet<>(previous.keySet());
      parents.addAll(updated.keySet());
      main.post(() -> {
        if (loader.isShutdown()) return;
        for (String parent : parents) notifyChildrenChanged(parent);
      });
    });
  }

  @Override
  public void onSharedPreferenceChanged(SharedPreferences preferences, String key) {
    if (preferences == library) {
      refreshCatalog(true);
    } else if (!"pendingAction".equals(key)) {
      main.removeCallbacks(updatePlayback);
      main.post(updatePlayback);
    }
  }

  private void syncPlayback() {
    boolean playing = playback.getBoolean("playing", false);
    boolean favorite = playback.getBoolean("isFavorite", false);
    String mode = playback.getString("playMode", "listLoop");
    session.setShuffleMode("random".equals(mode)
        ? PlaybackStateCompat.SHUFFLE_MODE_ALL : PlaybackStateCompat.SHUFFLE_MODE_NONE);
    int repeat = PlaybackStateCompat.REPEAT_MODE_NONE;
    if ("listLoop".equals(mode)) repeat = PlaybackStateCompat.REPEAT_MODE_ALL;
    if ("singleLoop".equals(mode)) repeat = PlaybackStateCompat.REPEAT_MODE_ONE;
    session.setRepeatMode(repeat);
    Bundle extras = new Bundle();
    extras.putString("playMode", mode);
    extras.putBoolean("isFavorite", favorite);
    session.setExtras(extras);
    session.setMetadata(new MediaMetadataCompat.Builder()
        .putString(MediaMetadataCompat.METADATA_KEY_TITLE, playback.getString("title", ""))
        .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, playback.getString("artist", ""))
        .putRating(MediaMetadataCompat.METADATA_KEY_USER_RATING, RatingCompat.newHeartRating(favorite))
        .build());
    session.setPlaybackState(new PlaybackStateCompat.Builder().setActions(ACTIONS)
        .setState(playing ? PlaybackStateCompat.STATE_PLAYING : PlaybackStateCompat.STATE_PAUSED,
            PlaybackStateCompat.PLAYBACK_POSITION_UNKNOWN, playing ? 1f : 0f)
        .addCustomAction(NotificationActionReceiver.ACTION_TOGGLE_FAVORITE,
            getString(favorite ? R.string.widget_unfavorite : R.string.widget_favorite),
            favorite ? R.drawable.ic_widget_fav_filled : R.drawable.ic_widget_fav)
        .addCustomAction(NotificationActionReceiver.ACTION_CYCLE_MODE,
            getString(R.string.cycle_mode), R.drawable.ic_shortcut_shuffle)
        .addCustomAction(NotificationActionReceiver.ACTION_CLOSE_PLAYER,
            getString(R.string.close_player), android.R.drawable.ic_menu_close_clear_cancel)
        .build());
  }

  private final class AutoControls extends MediaSessionCompat.Callback {
    private void dispatch(String action) {
      SystemEntryModule.dispatchShortcut(YuyinMediaBrowserService.this, action);
    }

    @Override public void onPlay() { dispatch("play"); }
    @Override public void onPause() { dispatch("pause"); }
    @Override public void onSkipToNext() { dispatch("next"); }
    @Override public void onSkipToPrevious() { dispatch("previous"); }

    @Override
    public void onPlayFromMediaId(String mediaId, Bundle extras) {
      if (!TextUtils.isEmpty(mediaId)) dispatch("auto_play:" + mediaId);
    }

    @Override
    public void onCustomAction(String action, Bundle extras) {
      if (NotificationActionReceiver.ACTION_TOGGLE_FAVORITE.equals(action)
          || NotificationActionReceiver.ACTION_CYCLE_MODE.equals(action)
          || NotificationActionReceiver.ACTION_CLOSE_PLAYER.equals(action)) {
        sendBroadcast(new Intent(YuyinMediaBrowserService.this, NotificationActionReceiver.class)
            .setAction(action));
      }
    }
  }

  @Override
  public void onDestroy() {
    library.unregisterOnSharedPreferenceChangeListener(this);
    playback.unregisterOnSharedPreferenceChangeListener(this);
    loader.shutdownNow();
    main.removeCallbacksAndMessages(null);
    session.release();
    super.onDestroy();
  }
}
