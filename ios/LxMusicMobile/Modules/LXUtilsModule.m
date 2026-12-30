#import "LXUtilsModule.h"
#import <React/RCTReloadCommand.h>
#import <React/RCTUIManager.h>
#import <React/RCTUtils.h>
#import <arpa/inet.h>
#import <ifaddrs.h>
#import <math.h>
#import <string.h>

@import AVFoundation;
@import ImageIO;
@import Network;
@import Photos;
@import PhotosUI;
@import UniformTypeIdentifiers;
@import UserNotifications;

static UIWindow *LXWindow(void)
{
  return RCTKeyWindow() ?: UIApplication.sharedApplication.delegate.window;
}

static UIEdgeInsets LXSafeArea(void)
{
  UIWindow *window = RCTKeyWindow();
  if (window) return window.safeAreaInsets;

  CGSize screen = UIScreen.mainScreen.bounds.size;
  BOOL tallPhone = UIDevice.currentDevice.userInterfaceIdiom == UIUserInterfaceIdiomPhone &&
      MAX(screen.width, screen.height) >= 812;
  return UIEdgeInsetsMake(tallPhone ? 44 : 20, 0, 0, 0);
}

static NSDictionary *LXWindowPixels(void)
{
  UIWindow *window = LXWindow();
  UIScreen *screen = window.screen ?: UIScreen.mainScreen;
  CGSize size = window ? window.bounds.size : screen.bounds.size;
  return @{@"width": @(size.width * screen.scale), @"height": @(size.height * screen.scale)};
}

// Split View can resize the window without changing device orientation.
@interface LXWindowSizeObserver : UIView
@property (nonatomic, copy) dispatch_block_t onLayout;
@end

@implementation LXWindowSizeObserver
- (void)layoutSubviews
{
  [super layoutSubviews];
  self.onLayout();
}
@end

static NSURL *LXDocumentsFolder(NSString *name, NSError **error)
{
  NSFileManager *files = NSFileManager.defaultManager;
  NSURL *documents = [files URLsForDirectory:NSDocumentDirectory inDomains:NSUserDomainMask].firstObject;
  NSURL *folder = [documents URLByAppendingPathComponent:name isDirectory:YES];
  return [files createDirectoryAtURL:folder withIntermediateDirectories:YES attributes:nil error:error] ? folder : nil;
}

static NSString *LXFileStem(NSString *name)
{
  NSString *stem = [name stringByReplacingOccurrencesOfString:@"[\\\\/:*?\"<>|\\p{Cc}]"
                                                  withString:@"_"
                                                     options:NSRegularExpressionSearch
                                                       range:NSMakeRange(0, name.length)];
  if (stem.length > 72) stem = [stem substringToIndex:[stem rangeOfComposedCharacterSequenceAtIndex:72].location];
  stem = [stem stringByTrimmingCharactersInSet:[NSCharacterSet characterSetWithCharactersInString:@" ._"]];
  return stem.length ? stem : @"云商音乐";
}

static NSString *LXAudioFormat(NSURL *file)
{
  NSFileHandle *handle = [NSFileHandle fileHandleForReadingFromURL:file error:nil];
  NSData *header = [handle readDataUpToLength:12 error:nil];
  [handle closeAndReturnError:nil];
  if (header.length < 12) return nil;

  const uint8_t *p = header.bytes;
  if (!memcmp(p, "fLaC", 4)) return @"flac";
  if (!memcmp(p, "OggS", 4)) return @"ogg";
  if (!memcmp(p, "RIFF", 4) && !memcmp(p + 8, "WAVE", 4)) return @"wav";
  if (p[0] == 0 && !memcmp(p + 4, "ftyp", 4)) return @"m4a";
  if (!memcmp(p, "ID3", 3)) return @"mp3";
  // MPEG sync, valid version, Layer III, bitrate and sample rate.
  if (p[0] == 0xff && (p[1] & 0xe6) == 0xe2 && (p[1] & 0x18) != 0x08 &&
      (p[2] & 0xf0) != 0xf0 && (p[2] & 0x0c) != 0x0c) return @"mp3";
  return nil;
}

static NSString *LXDownloadFormat(NSURL *file, double seconds)
{
  NSDictionary *attrs = [NSFileManager.defaultManager attributesOfItemAtPath:file.path error:nil];
  if (![attrs.fileType isEqualToString:NSFileTypeRegular] || attrs.fileSize < 4096) return nil;
  NSString *format = LXAudioFormat(file);
  if (!format || seconds <= 0) return format;

  // Match Android's preview cutoff when AVFoundation can read the container's duration.
  AVURLAsset *asset = [AVURLAsset URLAssetWithURL:file options:nil];
  double duration = CMTimeGetSeconds(asset.duration);
  return duration > 0 && duration < seconds * 0.9 ? nil : format;
}

static CGImageRef LXCreateThumbnail(NSURL *file, NSUInteger maxPixels)
{
  CGImageSourceRef source = CGImageSourceCreateWithURL((__bridge CFURLRef)file, NULL);
  if (!source) return NULL;
  NSDictionary *options = @{
    (__bridge NSString *)kCGImageSourceCreateThumbnailFromImageAlways: @YES,
    (__bridge NSString *)kCGImageSourceCreateThumbnailWithTransform: @YES,
    (__bridge NSString *)kCGImageSourceThumbnailMaxPixelSize: @(maxPixels),
  };
  CGImageRef image = CGImageSourceCreateThumbnailAtIndex(source, 0, (__bridge CFDictionaryRef)options);
  CFRelease(source);
  return image;
}

static NSString *LXArtworkAccent(NSURL *file)
{
  CGImageRef sample = LXCreateThumbnail(file, 36);
  if (!sample) return nil;
  uint8_t pixels[36 * 36][4] = {0};
  CGColorSpaceRef space = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
  CGContextRef context = CGBitmapContextCreate(pixels, 36, 36, 8, 36 * 4, space,
                                               kCGImageAlphaPremultipliedLast | kCGBitmapByteOrder32Big);
  CGColorSpaceRelease(space);
  if (!context) {
    CGImageRelease(sample);
    return nil;
  }
  CGContextDrawImage(context, CGRectMake(0, 0, 36, 36), sample);
  CGImageRelease(sample);
  CGContextRelease(context);

  // Group nearby colors so a few bright pixels can't dominate a large swatch.
  struct Swatch { int count, r, g, b; } colors[512] = {0};
  for (int i = 0; i < 36 * 36; i++) {
    const uint8_t *p = pixels[i];
    if (p[3] < 192) continue;
    int key = ((p[0] >> 5) << 6) | ((p[1] >> 5) << 3) | (p[2] >> 5);
    colors[key].count++;
    colors[key].r += p[0];
    colors[key].g += p[1];
    colors[key].b += p[2];
  }
  double best = 0;
  NSString *accent = nil;
  for (int i = 0; i < 512; i++) {
    struct Swatch c = colors[i];
    if (!c.count) continue;
    int r = c.r / c.count, g = c.g / c.count, b = c.b / c.count;
    int low = MIN(r, MIN(g, b)), high = MAX(r, MAX(g, b));
    if (high - low < 24) continue;
    double score = sqrt(c.count) * (high - low) * (255 - abs(high + low - 255));
    if (score > best) {
      best = score;
      accent = [NSString stringWithFormat:@"#%02X%02X%02X", r, g, b];
    }
  }
  return accent;
}

static BOOL LXShare(id item, NSString *title)
{
  UIViewController *presenter = RCTPresentedViewController();
  if (!presenter) return NO;
  UIActivityViewController *activity = [[UIActivityViewController alloc] initWithActivityItems:@[item]
                                                                        applicationActivities:nil];
  activity.title = title;
  UIPopoverPresentationController *popover = activity.popoverPresentationController;
  popover.sourceView = presenter.view;
  CGRect bounds = presenter.view.bounds;
  popover.sourceRect = CGRectMake(CGRectGetMidX(bounds), CGRectGetMidY(bounds), 1, 1);
  popover.permittedArrowDirections = 0;
  [presenter presentViewController:activity animated:YES completion:nil];
  return YES;
}

@interface LXUtilsModule () <PHPickerViewControllerDelegate>
@end

@implementation LXUtilsModule {
  dispatch_queue_t _musicQueue;
  nw_path_monitor_t _monitor;
  NSDictionary *_networkState;
  NSMutableArray<RCTPromiseResolveBlock> *_networkWaiters;
  LXWindowSizeObserver *_sizeObserver;
  NSDictionary *_lastSize;
  __weak UIVisualEffectView *_toast;
  RCTPromiseResolveBlock _coverResolve;
  RCTPromiseRejectBlock _coverReject;
}

RCT_EXPORT_MODULE(UtilsModule)

+ (BOOL)requiresMainQueueSetup
{
  return YES;
}

- (dispatch_queue_t)methodQueue
{
  return dispatch_get_main_queue();
}

- (instancetype)init
{
  if ((self = [super init])) {
    _musicQueue = dispatch_queue_create("cn.toside.music.mobile.offline", DISPATCH_QUEUE_SERIAL);
    _networkWaiters = [NSMutableArray new];
    _monitor = nw_path_monitor_create();
    nw_path_monitor_set_queue(_monitor, dispatch_get_main_queue());
    __weak typeof(self) weakSelf = self;
    nw_path_monitor_set_update_handler(_monitor, ^(nw_path_t path) {
      [weakSelf updateNetworkPath:path];
    });
    nw_path_monitor_start(_monitor);
  }
  return self;
}

- (void)invalidate
{
  nw_path_monitor_cancel(_monitor);
  [super invalidate];
}

- (NSArray<NSString *> *)supportedEvents
{
  return @[@"screen-state", @"screen-size-changed"];
}

- (NSDictionary *)constantsToExport
{
  UIEdgeInsets insets = LXSafeArea();
  return @{@"safeAreaTop": @(insets.top), @"safeAreaBottom": @(insets.bottom),
           @"safeAreaLeft": @(insets.left), @"safeAreaRight": @(insets.right)};
}

RCT_EXPORT_METHOD(getSafeAreaInsets:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  UIEdgeInsets insets = LXSafeArea();
  resolve(@{@"top": @(insets.top), @"bottom": @(insets.bottom),
            @"left": @(insets.left), @"right": @(insets.right)});
}

- (void)startObserving
{
  NSNotificationCenter *center = NSNotificationCenter.defaultCenter;
  [center addObserver:self selector:@selector(screenStateChanged:) name:UIApplicationDidEnterBackgroundNotification object:nil];
  [center addObserver:self selector:@selector(screenStateChanged:) name:UIApplicationWillEnterForegroundNotification object:nil];
  [center addObserver:self selector:@selector(windowChanged:) name:UIWindowDidBecomeKeyNotification object:nil];
  [center addObserver:self selector:@selector(windowChanged:) name:UIDeviceOrientationDidChangeNotification object:nil];
  [UIDevice.currentDevice beginGeneratingDeviceOrientationNotifications];
}

- (void)stopObserving
{
  [NSNotificationCenter.defaultCenter removeObserver:self];
  [UIDevice.currentDevice endGeneratingDeviceOrientationNotifications];
  [_sizeObserver removeFromSuperview];
  _sizeObserver = nil;
  _lastSize = nil;
}

- (void)screenStateChanged:(NSNotification *)notification
{
  BOOL active = [notification.name isEqualToString:UIApplicationWillEnterForegroundNotification];
  [self sendEventWithName:@"screen-state" body:@{@"state": active ? @"ON" : @"OFF"}];
}

- (void)windowChanged:(NSNotification *)notification
{
  if (!_sizeObserver) return;
  UIWindow *window = LXWindow();
  if (_sizeObserver.superview != window) {
    _sizeObserver.frame = window.bounds;
    [window addSubview:_sizeObserver];
  }
  NSDictionary *size = LXWindowPixels();
  if ([_lastSize isEqualToDictionary:size]) return;
  _lastSize = size;
  [self sendEventWithName:@"screen-size-changed" body:size];
}

RCT_EXPORT_METHOD(getWindowSize:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  resolve(LXWindowPixels());
}

RCT_EXPORT_METHOD(listenWindowSizeChanged)
{
  if (_sizeObserver) return;
  _lastSize = LXWindowPixels();
  _sizeObserver = [LXWindowSizeObserver new];
  _sizeObserver.autoresizingMask = UIViewAutoresizingFlexibleWidth | UIViewAutoresizingFlexibleHeight;
  _sizeObserver.userInteractionEnabled = NO;
  __weak typeof(self) weakSelf = self;
  _sizeObserver.onLayout = ^{ [weakSelf windowChanged:nil]; };
  [self windowChanged:nil];
}

- (void)updateNetworkPath:(nw_path_t)path
{
  BOOL connected = nw_path_get_status(path) == nw_path_status_satisfied;
  BOOL wifi = connected && nw_path_uses_interface_type(path, nw_interface_type_wifi);
  _networkState = @{@"connected": @(connected), @"isWifi": @(wifi)};
  for (RCTPromiseResolveBlock resolve in _networkWaiters) resolve(_networkState);
  _networkWaiters = nil;
}

RCT_EXPORT_METHOD(getNetworkState:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  // Wait for the first path instead of reporting a spurious offline state at launch.
  if (_networkState) resolve(_networkState);
  else [_networkWaiters addObject:resolve];
}

RCT_EXPORT_METHOD(isNetworkConnected:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  [self getNetworkState:^(id state) { resolve(state[@"connected"]); } rejecter:reject];
}

RCT_EXPORT_METHOD(showToast:(NSString *)message duration:(NSString *)duration position:(NSString *)position)
{
  UIWindow *window = LXWindow();
  if (!window || !message.length) return;
  [_toast removeFromSuperview];
  UIVisualEffectView *toast = [[UIVisualEffectView alloc] initWithEffect:
      [UIBlurEffect effectWithStyle:UIBlurEffectStyleSystemMaterialDark]];
  _toast = toast;
  toast.userInteractionEnabled = NO;
  toast.clipsToBounds = YES;
  toast.alpha = 0;

  UILabel *label = [UILabel new];
  label.text = message;
  label.textAlignment = NSTextAlignmentCenter;
  label.font = [UIFont systemFontOfSize:14 weight:UIFontWeightMedium];
  label.textColor = UIColor.whiteColor;
  label.numberOfLines = 3;
  CGRect area = UIEdgeInsetsInsetRect(window.bounds, window.safeAreaInsets);
  CGSize size = [label sizeThatFits:CGSizeMake(CGRectGetWidth(area) - 64, CGFLOAT_MAX)];
  label.frame = CGRectMake(16, 10, ceil(size.width), ceil(size.height));
  [toast.contentView addSubview:label];
  toast.bounds = CGRectMake(0, 0, ceil(size.width) + 32, ceil(size.height) + 20);
  CGFloat radius = CGRectGetHeight(toast.bounds) / 2;
  toast.layer.cornerRadius = radius;
  CGFloat y = CGRectGetMidY(area);
  if ([position isEqualToString:@"top"]) y = CGRectGetMinY(area) + 16 + radius;
  if ([position isEqualToString:@"bottom"]) y = CGRectGetMaxY(area) - 24 - radius;
  toast.center = CGPointMake(CGRectGetMidX(area), y);
  [window addSubview:toast];

  NSTimeInterval delay = [duration isEqualToString:@"long"] ? 3.5 : 2.0;
  [UIView animateWithDuration:0.18 animations:^{ toast.alpha = 1; } completion:^(BOOL finished) {
    [UIView animateWithDuration:0.2 delay:delay options:0 animations:^{ toast.alpha = 0; }
                     completion:^(BOOL done) { [toast removeFromSuperview]; }];
  }];
}

RCT_EXPORT_METHOD(pickPlaylistCover:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  UIViewController *presenter = RCTPresentedViewController();
  if (!presenter || _coverResolve) {
    reject(@"E_COVER", @"Cannot present image picker", nil);
    return;
  }
  PHPickerConfiguration *config = [PHPickerConfiguration new];
  config.filter = PHPickerFilter.imagesFilter;
  config.selectionLimit = 1;
  PHPickerViewController *picker = [[PHPickerViewController alloc] initWithConfiguration:config];
  picker.delegate = self;
  _coverResolve = resolve;
  _coverReject = reject;
  [presenter presentViewController:picker animated:YES completion:nil];
}

- (void)picker:(PHPickerViewController *)picker didFinishPicking:(NSArray<PHPickerResult *> *)results
{
  [picker dismissViewControllerAnimated:YES completion:nil];
  RCTPromiseResolveBlock resolve = _coverResolve;
  RCTPromiseRejectBlock reject = _coverReject;
  _coverResolve = nil;
  _coverReject = nil;
  if (!results.count) {
    resolve(nil);
    return;
  }

  NSItemProvider *provider = results.firstObject.itemProvider;
  [provider loadFileRepresentationForTypeIdentifier:UTTypeImage.identifier completionHandler:^(NSURL *url, NSError *loadError) {
    // The provider's temporary file is only valid inside this callback.
    CGImageRef image = url ? LXCreateThumbnail(url, 1080) : NULL;
    if (!image) {
      reject(@"E_COVER", @"Cannot read playlist cover", loadError);
      return;
    }
    NSData *jpeg = UIImageJPEGRepresentation([UIImage imageWithCGImage:image], 0.86);
    CGImageRelease(image);
    NSError *error = nil;
    NSURL *folder = LXDocumentsFolder(@"playlist_covers", &error);
    NSString *name = [NSUUID.UUID.UUIDString stringByAppendingPathExtension:@"jpg"];
    NSURL *target = [folder URLByAppendingPathComponent:name];
    if (!folder || ![jpeg writeToURL:target options:NSDataWritingAtomic error:&error]) {
      reject(@"E_COVER", @"Cannot save playlist cover", error);
      return;
    }
    resolve(target.absoluteString);
  }];
}

RCT_EXPORT_METHOD(extractArtworkAccent:(NSString *)url
                  resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  NSURL *source = [NSURL URLWithString:url];
  if (source.isFileURL) {
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_UTILITY, 0), ^{
      resolve(LXArtworkAccent(source));
    });
    return;
  }
  NSString *scheme = source.scheme.lowercaseString;
  if (![scheme isEqualToString:@"http"] && ![scheme isEqualToString:@"https"]) {
    resolve(nil);
    return;
  }
  NSURLRequest *request = [NSURLRequest requestWithURL:source cachePolicy:NSURLRequestUseProtocolCachePolicy timeoutInterval:8];
  [[NSURLSession.sharedSession downloadTaskWithRequest:request
      completionHandler:^(NSURL *file, NSURLResponse *response, NSError *error) {
        NSInteger status = ((NSHTTPURLResponse *)response).statusCode;
        resolve(!error && file && status >= 200 && status < 300 ? LXArtworkAccent(file) : nil);
      }] resume];
}

RCT_EXPORT_METHOD(publishMusic:(NSString *)tmp title:(NSString *)title artist:(NSString *)artist
                  album:(NSString *)album seconds:(double)seconds
                  resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  dispatch_async(_musicQueue, ^{
    NSFileManager *files = NSFileManager.defaultManager;
    NSURL *cache = [files URLsForDirectory:NSCachesDirectory inDomains:NSUserDomainMask].firstObject;
    NSURL *input = [tmp isEqualToString:tmp.lastPathComponent] ? [cache URLByAppendingPathComponent:tmp] : nil;
    NSString *format = input ? LXDownloadFormat(input, seconds) : nil;
    if (!format) {
      reject(@"E_AUDIO", @"Incomplete or invalid audio", nil);
      return;
    }

    NSError *error = nil;
    NSURL *folder = LXDocumentsFolder(@"Music", &error);
    if (!folder) {
      reject(@"E_AUDIO", @"Cannot create music directory", error);
      return;
    }
    NSString *stem = LXFileStem(artist.length ? [NSString stringWithFormat:@"%@ - %@", artist, title] : title);
    NSURL *target = [folder URLByAppendingPathComponent:[stem stringByAppendingPathExtension:format]];
    for (NSUInteger suffix = 1; [files fileExistsAtPath:target.path]; suffix++) {
      NSString *name = [NSString stringWithFormat:@"%@ (%lu)", stem, (unsigned long)suffix];
      target = [folder URLByAppendingPathComponent:[name stringByAppendingPathExtension:format]];
    }
    if (![files moveItemAtURL:input toURL:target error:&error]) {
      reject(@"E_AUDIO", @"Cannot save music file", error);
      return;
    }
    resolve(target.absoluteString);
  });
}

RCT_EXPORT_METHOD(savedMusicFormat:(NSString *)uri
                  resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  dispatch_async(_musicQueue, ^{
    NSURL *file = [NSURL URLWithString:uri];
    NSDictionary *attrs = file.isFileURL ? [NSFileManager.defaultManager attributesOfItemAtPath:file.path error:nil] : nil;
    if (![attrs.fileType isEqualToString:NSFileTypeRegular] || !attrs.fileSize) {
      resolve(nil);
      return;
    }
    NSString *format = LXAudioFormat(file) ?: file.pathExtension.lowercaseString;
    if ([format isEqualToString:@"mp4"]) format = @"m4a";
    if (![@[@"mp3", @"flac", @"m4a", @"ogg", @"wav"] containsObject:format]) {
      reject(@"E_AUDIO", [NSString stringWithFormat:@"Unsupported audio format: %@", format], nil);
      return;
    }
    resolve(format);
  });
}

RCT_EXPORT_METHOD(localMusicTags:(NSString *)path
                  resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  dispatch_async(_musicQueue, ^{
    NSURL *file = path.isAbsolutePath ? [NSURL fileURLWithPath:path] : [NSURL URLWithString:path];
    if (!file.isFileURL) {
      reject(@"E_AUDIO", @"Expected a local audio file", nil);
      return;
    }
    AVURLAsset *asset = [AVURLAsset URLAssetWithURL:file options:nil];
    NSString *composer = nil;
    NSString *genre = nil;
    for (AVMetadataItem *item in asset.metadata) {
      AVMetadataIdentifier key = item.identifier;
      if ([key isEqualToString:AVMetadataIdentifierID3MetadataComposer] ||
          [key isEqualToString:AVMetadataIdentifieriTunesMetadataComposer] ||
          [key isEqualToString:AVMetadataIdentifierQuickTimeMetadataComposer] ||
          [key isEqualToString:AVMetadataIdentifierQuickTimeUserDataComposer]) {
        composer = item.stringValue;
      } else if ([key isEqualToString:AVMetadataIdentifierID3MetadataContentType] ||
                 [key isEqualToString:AVMetadataIdentifieriTunesMetadataUserGenre] ||
                 [key isEqualToString:AVMetadataIdentifieriTunesMetadataPredefinedGenre] ||
                 [key isEqualToString:AVMetadataIdentifierQuickTimeMetadataGenre] ||
                 [key isEqualToString:AVMetadataIdentifierQuickTimeUserDataGenre]) {
        genre = item.stringValue;
      }
      if (composer && genre) break;
    }
    resolve(@{@"composer": composer ?: NSNull.null, @"genre": genre ?: NSNull.null});
  });
}

RCT_EXPORT_METHOD(captureViewPoster:(nonnull NSNumber *)viewTag title:(NSString *)title share:(BOOL)share
                  resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  UIView *view = [self.bridge.uiManager viewForReactTag:viewTag];
  if (!view || CGRectIsEmpty(view.bounds)) {
    reject(@"E_POSTER", @"Poster view is not ready", nil);
    return;
  }
  CGSize size = view.bounds.size;
  UIGraphicsImageRendererFormat *format = [UIGraphicsImageRendererFormat defaultFormat];
  format.scale = MIN(1440.0 / size.width, 2560.0 / size.height);
  UIGraphicsImageRenderer *renderer = [[UIGraphicsImageRenderer alloc] initWithSize:size format:format];
  __block BOOL rendered = NO;
  UIImage *image = [renderer imageWithActions:^(UIGraphicsImageRendererContext *context) {
    rendered = [view drawViewHierarchyInRect:(CGRect){CGPointZero, size} afterScreenUpdates:YES];
  }];
  if (!rendered) {
    reject(@"E_POSTER", @"Cannot render poster", nil);
    return;
  }

  dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{
    NSString *name = [LXFileStem(title) stringByAppendingPathExtension:@"png"];
    NSURL *target = [NSFileManager.defaultManager.temporaryDirectory URLByAppendingPathComponent:name];
    NSError *error = nil;
    if (![UIImagePNGRepresentation(image) writeToURL:target options:NSDataWritingAtomic error:&error]) {
      reject(@"E_POSTER", @"Cannot save poster", error);
      return;
    }
    if (share) {
      dispatch_async(dispatch_get_main_queue(), ^{
        if (LXShare(target, title)) resolve(target.absoluteString);
        else reject(@"E_SHARE", @"Cannot present share sheet", nil);
      });
      return;
    }

    [PHPhotoLibrary requestAuthorizationForAccessLevel:PHAccessLevelAddOnly handler:^(PHAuthorizationStatus status) {
      if (status != PHAuthorizationStatusAuthorized && status != PHAuthorizationStatusLimited) {
        resolve(target.absoluteString);
        return;
      }
      [PHPhotoLibrary.sharedPhotoLibrary performChanges:^{
        [PHAssetChangeRequest creationRequestForAssetFromImageAtFileURL:target];
      } completionHandler:^(BOOL success, NSError *saveError) {
        if (!success) NSLog(@"Poster retained in temporary directory: %@", saveError);
        resolve(target.absoluteString);
      }];
    }];
  });
}

RCT_EXPORT_METHOD(shareText:(NSString *)shareTitle title:(NSString *)title text:(NSString *)text)
{
  LXShare(text, shareTitle.length ? shareTitle : title);
}

RCT_EXPORT_METHOD(performHaptic:(NSString *)type)
{
  if ([type isEqualToString:@"tick"]) {
    [[UISelectionFeedbackGenerator new] selectionChanged];
  } else if ([type isEqualToString:@"confirm"]) {
    [[UINotificationFeedbackGenerator new] notificationOccurred:UINotificationFeedbackTypeSuccess];
  } else {
    UIImpactFeedbackStyle style = [type isEqualToString:@"longPress"] ? UIImpactFeedbackStyleMedium : UIImpactFeedbackStyleLight;
    [[[UIImpactFeedbackGenerator alloc] initWithStyle:style] impactOccurred];
  }
}

RCT_EXPORT_METHOD(reloadAccount)
{
  dispatch_async(dispatch_get_main_queue(), ^{
    RCTTriggerReloadCommandListeners(@"YunTone account changed");
  });
}

RCT_EXPORT_METHOD(exitApp)
{
  // iOS manages the application lifecycle.
}

RCT_EXPORT_METHOD(getSupportedAbis:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  resolve(@[@"arm64"]);
}

RCT_EXPORT_METHOD(installApk:(NSString *)filePath fileProviderAuthority:(NSString *)authority
                  resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  reject(@"UNSUPPORTED", @"Installing APKs is unsupported on iOS", nil);
}

RCT_EXPORT_METHOD(screenkeepAwake)
{
  UIApplication.sharedApplication.idleTimerDisabled = YES;
}

RCT_EXPORT_METHOD(screenUnkeepAwake)
{
  UIApplication.sharedApplication.idleTimerDisabled = NO;
}

RCT_EXPORT_METHOD(getWIFIIPV4Address:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  struct ifaddrs *interfaces = NULL;
  NSString *address = @"";
  if (getifaddrs(&interfaces) == 0) {
    for (struct ifaddrs *entry = interfaces; entry; entry = entry->ifa_next) {
      if (!entry->ifa_addr || entry->ifa_addr->sa_family != AF_INET || strcmp(entry->ifa_name, "en0")) continue;
      struct sockaddr_in *ip = (struct sockaddr_in *)entry->ifa_addr;
      char buffer[INET_ADDRSTRLEN];
      if (inet_ntop(AF_INET, &ip->sin_addr, buffer, sizeof(buffer))) address = [NSString stringWithUTF8String:buffer];
      break;
    }
    freeifaddrs(interfaces);
  }
  resolve(address);
}

RCT_EXPORT_METHOD(getDeviceName:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  resolve(UIDevice.currentDevice.name);
}

RCT_EXPORT_METHOD(isNotificationsEnabled:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  [UNUserNotificationCenter.currentNotificationCenter getNotificationSettingsWithCompletionHandler:^(UNNotificationSettings *settings) {
    UNAuthorizationStatus status = settings.authorizationStatus;
    resolve(@(status == UNAuthorizationStatusAuthorized || status == UNAuthorizationStatusProvisional ||
              status == UNAuthorizationStatusEphemeral));
  }];
}

RCT_EXPORT_METHOD(openNotificationPermissionActivity:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  NSURL *url = [NSURL URLWithString:UIApplicationOpenSettingsURLString];
  [UIApplication.sharedApplication openURL:url options:@{} completionHandler:^(BOOL success) {
    resolve(@(success));
  }];
}

RCT_EXPORT_METHOD(getSystemLocales:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  NSLocale *locale = [NSLocale localeWithLocaleIdentifier:NSLocale.preferredLanguages.firstObject];
  NSString *language = locale.languageCode.lowercaseString;
  NSString *country = locale.countryCode.lowercaseString;
  if ([language isEqualToString:@"zh"]) {
    BOOL traditional = [locale.scriptCode isEqualToString:@"Hant"] ||
        (!locale.scriptCode && [@[@"tw", @"hk", @"mo"] containsObject:country]);
    resolve(traditional ? @"zh_tw" : @"zh_cn");
  } else if ([language isEqualToString:@"en"]) {
    resolve(@"en_us");
  } else {
    resolve(country.length ? [NSString stringWithFormat:@"%@_%@", language, country] : language);
  }
}

RCT_EXPORT_METHOD(isIgnoringBatteryOptimization:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  resolve(@YES);
}

RCT_EXPORT_METHOD(requestIgnoreBatteryOptimization:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  resolve(@YES);
}

@end
