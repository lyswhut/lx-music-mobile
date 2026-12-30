#import "LXCacheModule.h"

static NSArray<NSURL *> *LXCacheDirectories(void)
{
  NSURL *caches = [NSFileManager.defaultManager URLsForDirectory:NSCachesDirectory
                                                       inDomains:NSUserDomainMask].firstObject;
  return @[caches, [NSURL fileURLWithPath:NSTemporaryDirectory() isDirectory:YES]];
}

@implementation LXCacheModule

RCT_EXPORT_MODULE(CacheModule)

+ (BOOL)requiresMainQueueSetup
{
  return NO;
}

- (dispatch_queue_t)methodQueue
{
  static dispatch_queue_t queue;
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    queue = dispatch_queue_create("LXMusic.Cache", DISPATCH_QUEUE_SERIAL);
  });
  return queue;
}

RCT_EXPORT_METHOD(getAppCacheSize:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)
{
  NSArray *keys = @[NSURLIsRegularFileKey, NSURLFileSizeKey];
  unsigned long long bytes = 0;
  for (NSURL *root in LXCacheDirectories()) {
    __block NSError *error = nil;
    NSDirectoryEnumerator *files = [NSFileManager.defaultManager
        enumeratorAtURL:root includingPropertiesForKeys:keys options:0
        errorHandler:^BOOL(NSURL *url, NSError *failure) {
          error = failure;
          return NO;
        }];
    for (NSURL *file in files) {
      @autoreleasepool {
        NSDictionary *values = [file resourceValuesForKeys:keys error:&error];
        if (!values) break;
        if ([values[NSURLIsRegularFileKey] boolValue]) bytes += [values[NSURLFileSizeKey] unsignedLongLongValue];
      }
    }
    if (error) {
      reject(@"E_CACHE_SIZE", error.localizedDescription, error);
      return;
    }
  }
  resolve(@(bytes));
}

RCT_EXPORT_METHOD(clearAppCache:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)
{
  [NSURLCache.sharedURLCache removeAllCachedResponses];
  NSFileManager *manager = NSFileManager.defaultManager;
  NSError *firstError = nil;
  for (NSURL *root in LXCacheDirectories()) {
    NSError *error = nil;
    NSArray *items = [manager contentsOfDirectoryAtURL:root includingPropertiesForKeys:nil options:0 error:&error];
    if (!items && !firstError) firstError = error;
    for (NSURL *item in items) {
      if ([manager removeItemAtURL:item error:&error]) continue;
      // A concurrent cache eviction already removed this entry.
      if ([error.domain isEqualToString:NSCocoaErrorDomain] && error.code == NSFileNoSuchFileError) continue;
      if (!firstError) firstError = error;
    }
  }
  if (firstError) reject(@"E_CACHE_CLEAR", firstError.localizedDescription, firstError);
  else resolve(nil);
}

@end
