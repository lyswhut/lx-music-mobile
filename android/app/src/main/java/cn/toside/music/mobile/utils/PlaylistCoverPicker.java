package cn.toside.music.mobile.utils;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.ImageDecoder;
import android.media.ThumbnailUtils;
import android.net.Uri;
import android.os.Build;
import android.util.Base64;

import com.facebook.react.bridge.BaseActivityEventListener;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;

final class PlaylistCoverPicker extends BaseActivityEventListener {
  private static final int REQUEST = 0x4c58;
  private static final int SIZE = 384;
  private final ContentResolver resolver;
  private Promise pending;

  PlaylistCoverPicker(ReactApplicationContext context) {
    resolver = context.getContentResolver();
    context.addActivityEventListener(this);
  }

  void open(Activity activity, Promise promise) {
    if (activity == null || pending != null) {
      promise.reject("E_PICKER", "Image picker unavailable");
      return;
    }
    Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT)
        .addCategory(Intent.CATEGORY_OPENABLE)
        .setType("image/*");
    pending = promise;
    try {
      activity.startActivityForResult(intent, REQUEST);
    } catch (ActivityNotFoundException e) {
      pending = null;
      promise.reject("E_PICKER", e);
    }
  }

  @Override
  public void onActivityResult(Activity activity, int request, int result, Intent data) {
    if (request != REQUEST || pending == null) return;
    Promise promise = pending;
    pending = null;
    if (result != Activity.RESULT_OK || data == null || data.getData() == null) {
      promise.resolve(null);
      return;
    }
    Uri uri = data.getData();
    AsyncTask.runTask(() -> thumbnail(uri), promise);
  }

  // Store only a small square JPEG. No long-lived permission to the original photo.
  private String thumbnail(Uri uri) throws IOException {
    Bitmap bitmap;
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      bitmap = ImageDecoder.decodeBitmap(ImageDecoder.createSource(resolver, uri), (decoder, info, source) -> {
        decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
        int longest = Math.max(info.getSize().getWidth(), info.getSize().getHeight());
        decoder.setTargetSampleSize(Math.max(1, longest / (SIZE * 2)));
      });
    } else {
      BitmapFactory.Options options = new BitmapFactory.Options();
      options.inJustDecodeBounds = true;
      try (InputStream stream = resolver.openInputStream(uri)) {
        BitmapFactory.decodeStream(stream, null, options);
      }
      options.inJustDecodeBounds = false;
      options.inSampleSize = 1;
      while (Math.max(options.outWidth, options.outHeight) / options.inSampleSize > SIZE * 3) {
        options.inSampleSize *= 2;
      }
      try (InputStream stream = resolver.openInputStream(uri)) {
        bitmap = BitmapFactory.decodeStream(stream, null, options);
      }
      if (bitmap == null) throw new IOException("Cannot decode cover image");
    }
    Bitmap square = ThumbnailUtils.extractThumbnail(bitmap, SIZE, SIZE, ThumbnailUtils.OPTIONS_RECYCLE_INPUT);
    ByteArrayOutputStream encoded = new ByteArrayOutputStream();
    if (!square.compress(Bitmap.CompressFormat.JPEG, 88, encoded)) throw new IOException("Cannot encode cover image");
    square.recycle();
    return "data:image/jpeg;base64," + Base64.encodeToString(encoded.toByteArray(), Base64.NO_WRAP);
  }
}
