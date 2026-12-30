package cn.toside.music.mobile.utils;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.WritableMap;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.Locale;

final class OfflineMusic {
  private static String extension(String mime) throws IOException {
    switch (mime) {
      case "audio/mpeg": return ".mp3";
      case "audio/flac": return ".flac";
      case "audio/mp4": return ".m4a";
      case "audio/aac": case "audio/aac-adts": return ".aac";
      case "audio/ogg": case "application/ogg": return ".ogg";
      case "audio/x-wav": case "audio/wav": return ".wav";
      default: throw new IOException("Unsupported audio format: " + mime);
    }
  }

  static String format(Context context, String path) throws IOException {
    Uri uri = Uri.parse(path);
    if ("file".equals(uri.getScheme())) {
      File file = new File(uri.getPath());
      if (!file.isFile()) return null;
      String name = file.getName();
      int dot = name.lastIndexOf('.');
      if (dot <= 0 || dot == name.length() - 1) return null;
      return name.substring(dot + 1).toUpperCase(Locale.ROOT);
    }
    try (Cursor cursor = context.getContentResolver().query(uri, new String[]{MediaStore.Audio.Media.MIME_TYPE}, null, null, null)) {
      if (cursor == null || !cursor.moveToFirst()) return null;
      return extension(cursor.getString(0)).substring(1).toUpperCase(Locale.ROOT);
    }
  }

  static WritableMap tags(Context context, String path) throws IOException {
    MediaMetadataRetriever metadata = new MediaMetadataRetriever();
    try {
      Uri uri = Uri.parse(path);
      if (path.startsWith("/")) metadata.setDataSource(path);
      else if ("content".equals(uri.getScheme()) || "file".equals(uri.getScheme())) metadata.setDataSource(context, uri);
      else throw new IOException("Expected a local audio file");
      WritableMap tags = Arguments.createMap();
      tags.putString("composer", metadata.extractMetadata(MediaMetadataRetriever.METADATA_KEY_COMPOSER));
      tags.putString("genre", metadata.extractMetadata(MediaMetadataRetriever.METADATA_KEY_GENRE));
      return tags;
    } finally {
      metadata.release();
    }
  }

  static String fileStem(String name) {
    name = name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
    if (name.length() > 72) name = name.substring(0, Character.isHighSurrogate(name.charAt(71)) ? 71 : 72);
    return name.matches("[._\\s]*") ? "云商音乐" : name;
  }

  static String publish(Context context, String tmp, String title, String artist, String album, int seconds) throws IOException {
    File input = new File(context.getCacheDir(), tmp);
    String mime;
    MediaMetadataRetriever metadata = new MediaMetadataRetriever();
    try {
      metadata.setDataSource(input.getAbsolutePath());
      mime = metadata.extractMetadata(MediaMetadataRetriever.METADATA_KEY_MIMETYPE);
      String duration = metadata.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION);
      if (mime == null || duration == null || Long.parseLong(duration) < Math.max(1, seconds * 900L)) {
        throw new IOException("Incomplete or invalid audio");
      }
    } finally {
      metadata.release();
    }
    String name = fileStem(artist.isEmpty() ? title : artist + " - " + title) + extension(mime);
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
      File target = new File(context.getFilesDir(), tmp + "-" + name);
      if (!input.renameTo(target)) throw new IOException("Cannot save music file");
      return Uri.fromFile(target).toString();
    }

    ContentResolver resolver = context.getContentResolver();
    ContentValues values = new ContentValues();
    values.put(MediaStore.Audio.Media.DISPLAY_NAME, name);
    values.put(MediaStore.Audio.Media.MIME_TYPE, mime);
    values.put(MediaStore.Audio.Media.TITLE, title);
    values.put(MediaStore.Audio.Media.ARTIST, artist);
    values.put(MediaStore.Audio.Media.ALBUM, album);
    values.put(MediaStore.Audio.Media.RELATIVE_PATH, Environment.DIRECTORY_MUSIC + "/云商音乐");
    values.put(MediaStore.Audio.Media.IS_PENDING, 1);
    Uri uri = resolver.insert(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, values);
    if (uri == null) throw new IOException("Cannot create music file");
    boolean complete = false;
    try {
      try (FileInputStream in = new FileInputStream(input);
           OutputStream out = resolver.openOutputStream(uri)) {
        if (out == null) throw new IOException("Cannot open music file");
        byte[] buffer = new byte[65536];
        int size;
        while ((size = in.read(buffer)) != -1) out.write(buffer, 0, size);
      }
      values.clear();
      values.put(MediaStore.Audio.Media.IS_PENDING, 0);
      if (resolver.update(uri, values, null, null) != 1) throw new IOException("Cannot publish music file");
      complete = true;
      return uri.toString();
    } finally {
      if (!complete) resolver.delete(uri, null, null);
    }
  }
}
