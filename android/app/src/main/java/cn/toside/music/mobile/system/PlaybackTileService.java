package cn.toside.music.mobile.system;

import android.app.PendingIntent;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;

import androidx.annotation.RequiresApi;

import cn.toside.music.mobile.MainActivity;
import cn.toside.music.mobile.R;

@RequiresApi(24)
public final class PlaybackTileService extends TileService {
  @Override
  public void onStartListening() {
    super.onStartListening();
    Tile tile = getQsTile();
    if (tile == null) return;
    SharedPreferences state = getSharedPreferences(SystemEntryModule.PREFS, MODE_PRIVATE);
    boolean playing = state.getBoolean("playing", false);
    String title = state.getString("title", "");
    String artist = state.getString("artist", "");
    String label = title.isEmpty() ? getString(R.string.app_name) : title;
    tile.setState(playing ? Tile.STATE_ACTIVE : Tile.STATE_INACTIVE);
    tile.setLabel(label);
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) tile.setSubtitle(artist);
    tile.setContentDescription(label + " " + artist + " " + getString(playing ? R.string.widget_pause : R.string.widget_play));
    tile.setIcon(Icon.createWithResource(this, R.drawable.ic_tile_music));
    tile.updateTile();
  }

  @Override
  @SuppressWarnings("deprecation")
  public void onClick() {
    super.onClick();
    if (SystemEntryModule.isListening()) {
      sendBroadcast(new Intent(this, NotificationActionReceiver.class)
          .setAction(NotificationActionReceiver.ACTION_TILE_PLAY_PAUSE));
      return;
    }
    Intent open = new Intent(this, MainActivity.class)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP)
        .putExtra(SystemEntryModule.EXTRA_SHORTCUT, "resume");
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      startActivityAndCollapse(PendingIntent.getActivity(this, 0, open,
          PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
    } else {
      startActivityAndCollapse(open);
    }
  }
}
