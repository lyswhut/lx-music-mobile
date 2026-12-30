#import "LXAudioFxModule.h"

@implementation LXAudioFxModule

RCT_EXPORT_MODULE(AudioFxModule)

+ (BOOL)requiresMainQueueSetup
{
  return NO;
}

RCT_EXPORT_METHOD(applyAudioFx:(BOOL)enabled
                  bands:(NSArray<NSNumber *> *)bands
                  bassStrength:(NSInteger)bassStrength
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)
{
  // The iOS player does not expose an audio effects chain.
  resolve(@NO);
}

RCT_EXPORT_METHOD(releaseAudioFx)
{
}

@end
