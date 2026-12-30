package cn.toside.music.mobile.audiofx;

import android.bluetooth.BluetoothA2dp;
import android.bluetooth.BluetoothProfile;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.media.AudioDeviceCallback;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.os.Build;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableMap;

import java.util.Locale;
import java.util.regex.Pattern;

public final class AudioDeviceModule extends ReactContextBaseJavaModule {
  private static final Pattern CAR_NAME = Pattern.compile(
      "car|auto|bmw|tesla|byd|audi(?!o)|benz|geely|车载|宝马|特斯拉|比亚迪|奥迪|奔驰|吉利",
      Pattern.CASE_INSENSITIVE);
  private static final Device SPEAKER = new Device("speaker:default", "扬声器", "speaker");
  private static final Device WIRED = new Device("wired:default", "有线耳机", "wired");

  private final AudioManager audioManager;
  private AudioDeviceCallback callback;
  private Device current;

  private final BroadcastReceiver receiver = new BroadcastReceiver() {
    @Override
    public void onReceive(Context context, Intent intent) {
      if (AudioManager.ACTION_HEADSET_PLUG.equals(intent.getAction())) {
        int state = intent.getIntExtra("state", -1);
        if (state == 0 || state == 1) updateOutput(state == 1);
      } else if (BluetoothA2dp.ACTION_CONNECTION_STATE_CHANGED.equals(intent.getAction())) {
        int state = intent.getIntExtra(BluetoothProfile.EXTRA_STATE, -1);
        if (state == BluetoothProfile.STATE_CONNECTED || state == BluetoothProfile.STATE_DISCONNECTED) {
          updateOutput(state == BluetoothProfile.STATE_CONNECTED);
        }
      }
    }
  };

  AudioDeviceModule(ReactApplicationContext context) {
    super(context);
    audioManager = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
  }

  @Override
  public String getName() {
    return "AudioDeviceModule";
  }

  @Override
  public synchronized void initialize() {
    current = readOutput();
    IntentFilter filter = new IntentFilter(AudioManager.ACTION_HEADSET_PLUG);
    filter.addAction(BluetoothA2dp.ACTION_CONNECTION_STATE_CHANGED);
    getReactApplicationContext().registerReceiver(receiver, filter);
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      callback = new AudioDeviceCallback() {
        @Override
        public void onAudioDevicesAdded(AudioDeviceInfo[] devices) {
          updateOutput(true);
        }

        @Override
        public void onAudioDevicesRemoved(AudioDeviceInfo[] devices) {
          updateOutput(false);
        }
      };
      audioManager.registerAudioDeviceCallback(callback, null);
    }
  }

  @ReactMethod
  public void getCurrentOutputDevice(Promise promise) {
    promise.resolve(readOutput().toMap());
  }

  @ReactMethod
  public void isAudioActive(Promise promise) {
    boolean playing = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
        ? !audioManager.getActivePlaybackConfigurations().isEmpty()
        : audioManager.isMusicActive();
    promise.resolve(playing || audioManager.getMode() != AudioManager.MODE_NORMAL);
  }

  private Device readOutput() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
      if (audioManager.isBluetoothA2dpOn()) return new Device("bt:default", "蓝牙设备", "bluetooth");
      return audioManager.isWiredHeadsetOn() ? WIRED : SPEAKER;
    }

    Device output = SPEAKER;
    for (AudioDeviceInfo device : audioManager.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
      switch (device.getType()) {
        case AudioDeviceInfo.TYPE_BLUETOOTH_A2DP:
        case AudioDeviceInfo.TYPE_BLE_HEADSET:
          return Device.named("bluetooth", device.getProductName().toString());
        case AudioDeviceInfo.TYPE_USB_HEADSET:
        case AudioDeviceInfo.TYPE_USB_DEVICE:
          output = Device.named("usb", device.getProductName().toString());
          break;
        case AudioDeviceInfo.TYPE_WIRED_HEADSET:
        case AudioDeviceInfo.TYPE_WIRED_HEADPHONES:
          if (output == SPEAKER) output = WIRED;
          break;
      }
    }
    return output;
  }

  private synchronized void updateOutput(boolean connected) {
    if (current == null) return;
    Device next = readOutput();
    if (current.id.equals(next.id)) return;
    String previousType = current.type;
    current = next;
    ReactApplicationContext context = getReactApplicationContext();
    if (!context.hasActiveReactInstance()) return;
    WritableMap event = Arguments.createMap();
    event.putMap("device", next.toMap());
    event.putString("previousType", previousType);
    event.putBoolean("connected", connected && next != SPEAKER);
    context.emitDeviceEvent("audio-device-changed", event);
  }

  @Override
  public synchronized void invalidate() {
    if (current != null) {
      current = null;
      getReactApplicationContext().unregisterReceiver(receiver);
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        audioManager.unregisterAudioDeviceCallback(callback);
      }
    }
    super.invalidate();
  }

  private static final class Device {
    final String id;
    final String name;
    final String type;

    Device(String id, String name, String type) {
      this.id = id;
      this.name = name;
      this.type = type;
    }

    static Device named(String type, String productName) {
      String name = productName.trim();
      String key = name.toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{N}]+", "_").replaceAll("^_|_$", "");
      String prefix = type.equals("bluetooth") ? "bt:" : "usb:";
      return new Device(prefix + (key.isEmpty() ? "default" : key), name, type);
    }

    WritableMap toMap() {
      WritableMap map = Arguments.createMap();
      map.putString("id", id);
      map.putString("name", name);
      map.putString("type", type);
      map.putBoolean("isCarBluetooth", type.equals("bluetooth") && CAR_NAME.matcher(name).find());
      return map;
    }
  }
}
