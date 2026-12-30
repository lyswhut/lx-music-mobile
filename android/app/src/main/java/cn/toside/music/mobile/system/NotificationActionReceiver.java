package cn.toside.music.mobile.system;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public final class NotificationActionReceiver extends BroadcastReceiver {
  private static final String PREFIX = "cn.toside.music.mobile.";
  public static final String ACTION_TOGGLE_FAVORITE = PREFIX + "ACTION_TOGGLE_FAVORITE";
  public static final String ACTION_CYCLE_MODE = PREFIX + "ACTION_CYCLE_MODE";
  public static final String ACTION_CLOSE_PLAYER = PREFIX + "ACTION_CLOSE_PLAYER";
  public static final String ACTION_TILE_PLAY_PAUSE = PREFIX + "ACTION_TILE_PLAY_PAUSE";

  @Override
  public void onReceive(Context context, Intent intent) {
    String action = intent.getAction();
    String command;
    if (ACTION_TOGGLE_FAVORITE.equals(action)) command = "toggle_favorite";
    else if (ACTION_CYCLE_MODE.equals(action)) command = "cycle_mode";
    else if (ACTION_CLOSE_PLAYER.equals(action)) command = "close_player";
    else if (ACTION_TILE_PLAY_PAUSE.equals(action)) command = "tile_play_pause";
    else return;
    SystemEntryModule.dispatchShortcut(context, command);
  }
}
