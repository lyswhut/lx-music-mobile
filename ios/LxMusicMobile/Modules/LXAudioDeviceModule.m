#import "LXAudioDeviceModule.h"
#import <AVFoundation/AVFoundation.h>

static NSString *const LXAudioDeviceChanged = @"audio-device-changed";

static NSDictionary *LXDevice(AVAudioSessionPortDescription *port, NSString *type)
{
  BOOL isCar = [type isEqualToString:@"car"];
  if ([type isEqualToString:@"bluetooth"]) {
    NSString *pattern = @"car|auto|bmw|benz|tesla|audi(?!o)|honda|toyota|byd|geely|车载|宝马|奔驰|特斯拉|奥迪|本田|丰田|比亚迪|吉利";
    isCar = [port.portName rangeOfString:pattern
                                options:NSRegularExpressionSearch | NSCaseInsensitiveSearch].location != NSNotFound;
  }
  return @{@"id": port.UID, @"name": port.portName, @"type": type, @"isCarBluetooth": @(isCar)};
}

static NSDictionary *LXCurrentOutputDevice(void)
{
  AVAudioSessionPortDescription *bluetooth = nil;
  AVAudioSessionPortDescription *usb = nil;
  AVAudioSessionPortDescription *wired = nil;
  for (AVAudioSessionPortDescription *port in AVAudioSession.sharedInstance.currentRoute.outputs) {
    AVAudioSessionPort type = port.portType;
    if ([type isEqualToString:AVAudioSessionPortCarAudio]) return LXDevice(port, @"car");
    if ([type isEqualToString:AVAudioSessionPortBluetoothA2DP] ||
        [type isEqualToString:AVAudioSessionPortBluetoothHFP] ||
        [type isEqualToString:AVAudioSessionPortBluetoothLE]) {
      bluetooth = port;
    } else if ([type isEqualToString:AVAudioSessionPortUSBAudio]) {
      usb = port;
    } else if ([type isEqualToString:AVAudioSessionPortHeadphones] ||
               [type isEqualToString:AVAudioSessionPortLineOut]) {
      wired = port;
    }
  }
  if (bluetooth) return LXDevice(bluetooth, @"bluetooth");
  if (usb) return LXDevice(usb, @"usb");
  if (wired) return LXDevice(wired, @"wired");
  return @{@"id": @"speaker:default", @"name": @"Speaker", @"type": @"speaker", @"isCarBluetooth": @NO};
}

@implementation LXAudioDeviceModule {
  NSDictionary *_currentDevice;
}

RCT_EXPORT_MODULE(AudioDeviceModule)
@synthesize methodQueue = _methodQueue;

+ (BOOL)requiresMainQueueSetup
{
  return NO;
}

- (NSArray<NSString *> *)supportedEvents
{
  return @[LXAudioDeviceChanged];
}

RCT_EXPORT_METHOD(getCurrentOutputDevice:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)
{
  resolve(LXCurrentOutputDevice());
}

- (void)startObserving
{
  [NSNotificationCenter.defaultCenter addObserver:self
                                         selector:@selector(routeChanged:)
                                             name:AVAudioSessionRouteChangeNotification
                                           object:AVAudioSession.sharedInstance];
  _currentDevice = LXCurrentOutputDevice();
}

- (void)stopObserving
{
  [NSNotificationCenter.defaultCenter removeObserver:self
                                                name:AVAudioSessionRouteChangeNotification
                                              object:AVAudioSession.sharedInstance];
  _currentDevice = nil;
}

- (void)routeChanged:(NSNotification *)notification
{
  AVAudioSessionRouteChangeReason reason = [notification.userInfo[AVAudioSessionRouteChangeReasonKey] unsignedIntegerValue];
  dispatch_async(self.methodQueue, ^{
    NSDictionary *previous = self->_currentDevice;
    if (!previous) return;
    NSDictionary *device = LXCurrentOutputDevice();
    if ([device[@"id"] isEqualToString:previous[@"id"]]) return;
    self->_currentDevice = device;
    BOOL connected = reason == AVAudioSessionRouteChangeReasonNewDeviceAvailable &&
        ![device[@"type"] isEqualToString:@"speaker"];
    [self sendEventWithName:LXAudioDeviceChanged body:@{
      @"device": device, @"previousType": previous[@"type"], @"connected": @(connected)
    }];
  });
}

@end
