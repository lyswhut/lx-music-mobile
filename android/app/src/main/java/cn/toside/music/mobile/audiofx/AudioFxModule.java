package cn.toside.music.mobile.audiofx;

import android.annotation.TargetApi;
import android.media.AudioFormat;
import android.media.MediaCodec;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.media.audiofx.AudioEffect;
import android.media.audiofx.BassBoost;
import android.media.audiofx.DynamicsProcessing;
import android.media.audiofx.Equalizer;
import android.media.audiofx.LoudnessEnhancer;
import android.net.Uri;
import android.os.Build;
import android.os.SystemClock;
import android.util.Log;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.ReadableType;
import com.facebook.react.bridge.WritableMap;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.ShortBuffer;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;

public class AudioFxModule extends ReactContextBaseJavaModule {
  private static final String NAME = "AudioFxModule";
  private static final int BAND_COUNT = 5;
  private static final long WINDOW_US = 2_000_000;
  private final ExecutorService measurements = Executors.newSingleThreadExecutor();
  private int audioSessionId = 0;
  private boolean useEqualizer;
  private double[] bands;
  private int bassStrength;
  private boolean loudnessEnabled;
  private int gainMb;
  private Equalizer equalizer;
  private BassBoost bassBoost;
  private AudioEffect loudness;

  AudioFxModule(ReactApplicationContext reactContext) {
    super(reactContext);
  }

  @Override
  public String getName() {
    return NAME;
  }

  @ReactMethod
  public synchronized void setAudioSessionId(int sessionId) {
    if (sessionId <= 0) {
      Log.w(NAME, "No player audio session (" + sessionId + "), using session 0");
      sessionId = 0;
    }
    if (audioSessionId == sessionId) return;
    releaseEffects();
    audioSessionId = sessionId;
    applyEffects(true, true);
  }

  @ReactMethod
  public synchronized void applyAudioFx(boolean enabled, ReadableArray bandDbValues, int bassStrength, Promise promise) {
    double[] bands = new double[BAND_COUNT];
    boolean useEqualizer = enabled && bassStrength <= 0;
    if (enabled) {
      if (bandDbValues == null || bandDbValues.size() != BAND_COUNT) {
        promise.resolve(false);
        return;
      }
      for (int i = 0; i < BAND_COUNT; i++) {
        if (bandDbValues.getType(i) != ReadableType.Number) {
          promise.resolve(false);
          return;
        }
        bands[i] = Math.max(-12, Math.min(12, bandDbValues.getDouble(i)));
        if (bands[i] != 0) useEqualizer = true;
      }
    }

    this.bands = bands;
    this.useEqualizer = useEqualizer;
    this.bassStrength = enabled ? Math.max(0, Math.min(1000, bassStrength)) : 0;
    promise.resolve(applyEffects(true, false));
  }

  @ReactMethod
  public synchronized void applyLoudnessNormalization(boolean enabled, int gainMb, Promise promise) {
    loudnessEnabled = enabled;
    this.gainMb = Math.max(-1200, Math.min(1200, gainMb));
    promise.resolve(applyEffects(false, true));
  }

  private boolean applyEffects(boolean updateTone, boolean updateLoudness) {
    boolean applied = true;
    if (updateTone) {
      applied = applyEqualizer();
      applied &= applyBassBoost();
    }
    if (updateLoudness) applied &= applyLoudness();
    if (applied || audioSessionId == 0) return applied;

    // Keep all three effects on the same session, even if only one failed.
    Log.w(NAME, "Effects unavailable on session " + audioSessionId + ", retrying on session 0");
    releaseEffects();
    audioSessionId = 0;
    return applyEffects(true, true);
  }

  private boolean applyEqualizer() {
    if (!useEqualizer) {
      release(equalizer);
      equalizer = null;
      return true;
    }
    try {
      if (equalizer == null) equalizer = new Equalizer(0, audioSessionId);
      int count = equalizer.getNumberOfBands();
      short[] range = equalizer.getBandLevelRange();
      for (short band = 0; band < count; band++) {
        double position = count == 1 ? BAND_COUNT / 2 : (double) band * (BAND_COUNT - 1) / (count - 1);
        int left = (int) position;
        int right = Math.min(left + 1, BAND_COUNT - 1);
        double db = bands[left] + (bands[right] - bands[left]) * (position - left);
        long level = Math.round(db * 100);
        equalizer.setBandLevel(band, (short) Math.max(range[0], Math.min(range[1], level)));
      }
      return count > 0 && equalizer.setEnabled(true) == AudioEffect.SUCCESS;
    } catch (RuntimeException | LinkageError error) {
      Log.w(NAME, "Equalizer unavailable on session " + audioSessionId, error);
      release(equalizer);
      equalizer = null;
      return false;
    }
  }

  private boolean applyBassBoost() {
    if (bassStrength == 0) {
      release(bassBoost);
      bassBoost = null;
      return true;
    }
    try {
      if (bassBoost == null) bassBoost = new BassBoost(0, audioSessionId);
      bassBoost.setStrength((short) bassStrength);
      return bassBoost.setEnabled(true) == AudioEffect.SUCCESS;
    } catch (RuntimeException | LinkageError error) {
      Log.w(NAME, "BassBoost unavailable on session " + audioSessionId, error);
      release(bassBoost);
      bassBoost = null;
      return false;
    }
  }

  @TargetApi(28)
  private boolean applyDynamicsProcessing() {
    if (loudness == null) {
      // Linked stereo limiter, no EQ or multiband compression in this stage.
      DynamicsProcessing.Config config = new DynamicsProcessing.Config.Builder(
          DynamicsProcessing.VARIANT_FAVOR_FREQUENCY_RESOLUTION, 2, false, 0, false, 0, false, 0, true)
          .setLimiterAllChannelsTo(new DynamicsProcessing.Limiter(true, true, 0, 1f, 60f, 20f, -1f, 0f))
          .build();
      loudness = new DynamicsProcessing(0, audioSessionId, config);
    }
    ((DynamicsProcessing) loudness).setInputGainAllChannelsTo(gainMb / 100f);
    return loudness.setEnabled(true) == AudioEffect.SUCCESS;
  }

  private boolean applyLoudness() {
    if (!loudnessEnabled) {
      release(loudness);
      loudness = null;
      return true;
    }
    if (Build.VERSION.SDK_INT >= 28 && !(loudness instanceof LoudnessEnhancer)) {
      try {
        if (applyDynamicsProcessing()) return true;
      } catch (RuntimeException | LinkageError error) {
        Log.w(NAME, "DynamicsProcessing unavailable on session " + audioSessionId, error);
      }
      release(loudness);
      loudness = null;
      if (audioSessionId != 0) return false;
    }
    try {
      if (loudness == null) loudness = new LoudnessEnhancer(audioSessionId);
      ((LoudnessEnhancer) loudness).setTargetGain(Math.max(0, gainMb));
      return loudness.setEnabled(true) == AudioEffect.SUCCESS;
    } catch (RuntimeException | LinkageError error) {
      Log.w(NAME, "LoudnessEnhancer unavailable on session " + audioSessionId, error);
      release(loudness);
      loudness = null;
      return false;
    }
  }

  private static void release(AudioEffect effect) {
    if (effect == null) return;
    try {
      try {
        effect.setEnabled(false);
      } finally {
        effect.release();
      }
    } catch (RuntimeException | LinkageError error) {
      Log.w(NAME, "Failed to release audio effect", error);
    }
  }

  private void releaseEffects() {
    release(equalizer);
    release(bassBoost);
    release(loudness);
    equalizer = null;
    bassBoost = null;
    loudness = null;
  }

  @ReactMethod
  public synchronized void releaseAudioFx() {
    useEqualizer = false;
    bassStrength = 0;
    loudnessEnabled = false;
    releaseEffects();
  }

  @ReactMethod
  public void measureAudioLoudness(String filePath, Promise promise) {
    try {
      measurements.execute(() -> {
        WritableMap result = null;
        try {
          if (!measurements.isShutdown()) result = measureFile(filePath);
        } catch (IOException | RuntimeException | LinkageError error) {
          Log.w(NAME, "Could not measure offline audio", error);
        }
        promise.resolve(result);
      });
    } catch (RejectedExecutionException afterInvalidate) {
      promise.resolve(null);
    }
  }

  private WritableMap measureFile(String filePath) throws IOException {
    MediaExtractor extractor = new MediaExtractor();
    try {
      Uri uri = Uri.parse(filePath);
      if (uri.getScheme() == null) extractor.setDataSource(filePath);
      else if ("file".equals(uri.getScheme()) || "content".equals(uri.getScheme())) {
        extractor.setDataSource(getReactApplicationContext(), uri, null);
      } else return null;

      for (int i = 0; i < extractor.getTrackCount(); i++) {
        MediaFormat format = extractor.getTrackFormat(i);
        String mime = format.getString(MediaFormat.KEY_MIME);
        if (mime == null || !mime.startsWith("audio/")) continue;
        extractor.selectTrack(i);
        MediaCodec decoder = MediaCodec.createDecoderByType(mime);
        try {
          decoder.configure(format, null, null, 0);
          decoder.start();
          long duration = format.containsKey(MediaFormat.KEY_DURATION) ? format.getLong(MediaFormat.KEY_DURATION) : 0;
          Rms rms = new Rms();
          long[] positions = samplePositions(duration);
          for (int window = 0; window < positions.length; window++) {
            if (measurements.isShutdown()) return null;
            if (window > 0) decoder.flush();
            if (positions[window] > 0) extractor.seekTo(positions[window], MediaExtractor.SEEK_TO_CLOSEST_SYNC);
            sampleWindow(extractor, decoder, rms);
          }
          return rms.result();
        } finally {
          decoder.release();
        }
      }
      return null;
    } finally {
      extractor.release();
    }
  }

  private static long[] samplePositions(long duration) {
    if (duration < 2 * WINDOW_US) return new long[] { 0 };
    long last = duration - WINDOW_US;
    if (duration < 3 * WINDOW_US) return new long[] { 0, last };
    // Avoid silent intros and fade-outs without overlapping the middle window.
    long inset = Math.min(5_000_000, (duration - 3 * WINDOW_US) / 10);
    return new long[] { inset, last / 2, last - inset };
  }

  private void sampleWindow(MediaExtractor extractor, MediaCodec decoder, Rms rms) throws IOException {
    long endUs = extractor.getSampleTime() + WINDOW_US;
    long deadline = SystemClock.elapsedRealtime() + 5000;
    MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
    boolean inputDone = false;
    int remaining = -1;
    while (!measurements.isShutdown()) {
      if (SystemClock.elapsedRealtime() >= deadline) throw new IOException("Audio decoder timed out");
      if (!inputDone) {
        int input = decoder.dequeueInputBuffer(5000);
        if (input >= 0) {
          long time = extractor.getSampleTime();
          int size = time < 0 || time >= endUs ? -1 : extractor.readSampleData(decoder.getInputBuffer(input), 0);
          if (size < 0) {
            decoder.queueInputBuffer(input, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM);
            inputDone = true;
          } else {
            decoder.queueInputBuffer(input, 0, size, time, 0);
            extractor.advance();
          }
        }
      }
      int output = decoder.dequeueOutputBuffer(info, inputDone ? 5000 : 0);
      if (output < 0) continue;
      try {
        if (info.size > 0 && (info.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) == 0) {
          if (remaining < 0) {
            MediaFormat pcm = decoder.getOutputFormat(output);
            if (pcm.containsKey(MediaFormat.KEY_PCM_ENCODING) &&
                pcm.getInteger(MediaFormat.KEY_PCM_ENCODING) != AudioFormat.ENCODING_PCM_16BIT) {
              throw new IOException("Expected 16-bit PCM");
            }
            remaining = (int) (WINDOW_US * pcm.getInteger(MediaFormat.KEY_SAMPLE_RATE)
                * pcm.getInteger(MediaFormat.KEY_CHANNEL_COUNT) / 1_000_000);
          }
          remaining -= rms.add(decoder.getOutputBuffer(output), remaining);
        }
      } finally {
        decoder.releaseOutputBuffer(output, false);
      }
      if (remaining == 0 || (info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) return;
    }
  }

  private static final class Rms {
    private long sumSquares;
    private long count;

    int add(ByteBuffer buffer, int limit) {
      ShortBuffer pcm = buffer.order(ByteOrder.nativeOrder()).asShortBuffer();
      int size = Math.min(limit, pcm.remaining());
      for (int i = 0; i < size; i++) {
        int sample = pcm.get();
        sumSquares += sample * sample;
      }
      count += size;
      return size;
    }

    WritableMap result() {
      if (sumSquares == 0) return null;
      double rmsDb = 10 * Math.log10((double) sumSquares / count / (32768.0 * 32768.0));
      int gain = (int) Math.round((-14.0 - rmsDb) * 100);
      WritableMap result = Arguments.createMap();
      result.putDouble("rmsDb", rmsDb);
      result.putInt("recommendedGainMb", Math.max(-900, Math.min(900, gain)));
      return result;
    }
  }

  @Override
  public void invalidate() {
    measurements.shutdown();
    releaseAudioFx();
    super.invalidate();
  }
}
