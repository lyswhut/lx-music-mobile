#import "LXLocalMediaModule.h"
#import "LXCryptoModule.h"

#import <AVFoundation/AVFoundation.h>
#import <CoreMedia/CoreMedia.h>
#import <UIKit/UIKit.h>
#include <math.h>
#include <string.h>

static NSURL *LXFileURL(NSString *path)
{
  if ([path hasPrefix:@"file://"]) {
    path = [[path substringFromIndex:@"file://".length] stringByRemovingPercentEncoding];
  }
  return [path hasPrefix:@"/"] ? [NSURL fileURLWithPath:path] : nil;
}

static AVURLAsset *LXLocalAsset(NSString *filePath, RCTPromiseRejectBlock reject)
{
  NSURL *url = LXFileURL(filePath);
  if (!url) {
    reject(@"E_INVALID_PATH", @"Expected a local audio file path", nil);
    return nil;
  }
  NSError *error = nil;
  if (![url checkResourceIsReachableAndReturnError:&error]) {
    reject(@"E_MEDIA_READ", error.localizedDescription, error);
    return nil;
  }
  return [AVURLAsset URLAssetWithURL:url options:nil];
}

static AVMetadataItem *LXCommonItem(AVAsset *asset, AVMetadataKey key)
{
  return [AVMetadataItem metadataItemsFromArray:asset.commonMetadata
                                        withKey:key
                                       keySpace:AVMetadataKeySpaceCommon].firstObject;
}

@implementation LXLocalMediaModule

RCT_EXPORT_MODULE(LXLocalMediaModule)

+ (BOOL)requiresMainQueueSetup
{
  return NO;
}

- (dispatch_queue_t)methodQueue
{
  static dispatch_queue_t queue;
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    queue = dispatch_queue_create("LXMusic.LocalMedia", DISPATCH_QUEUE_SERIAL);
  });
  return queue;
}

RCT_EXPORT_METHOD(readMetadata:(NSString *)filePath
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)
{
  AVURLAsset *asset = LXLocalAsset(filePath, reject);
  if (!asset) return;

  AVAssetTrack *track = [asset tracksWithMediaType:AVMediaTypeAudio].firstObject;
  double seconds = CMTimeGetSeconds(asset.duration);
  if (!track || !isfinite(seconds) || seconds <= 0) {
    // The importer skips unsupported files and reports them at the end of the batch.
    resolve([NSNull null]);
    return;
  }
  NSNumber *size = nil;
  NSError *error = nil;
  if (![asset.URL getResourceValue:&size forKey:NSURLFileSizeKey error:&error]) {
    reject(@"E_MEDIA_READ", error.localizedDescription, error);
    return;
  }

  NSString *title = LXCommonItem(asset, AVMetadataCommonKeyTitle).stringValue;
  NSString *artist = LXCommonItem(asset, AVMetadataCommonKeyArtist).stringValue ?: @"";
  NSString *ext = asset.URL.pathExtension;
  // jaudiotagger's MP3AudioHeader truncates, whereas GenericAudioHeader rounds.
  double interval = [ext.lowercaseString isEqualToString:@"mp3"] ? floor(seconds) : round(seconds);
  id format = track.formatDescriptions.firstObject;
  NSString *encoding = format ? (__bridge NSString *)CMFormatDescriptionGetExtension(
      (__bridge CMFormatDescriptionRef)format, kCMFormatDescriptionExtension_FormatName) : nil;
  double rate = track.estimatedDataRate;
  if (rate <= 0 || !isfinite(rate)) rate = size.doubleValue * 8 / seconds;
  resolve(@{
    @"name": title.length ? title : asset.URL.lastPathComponent.stringByDeletingPathExtension,
    @"singer": [artist stringByReplacingOccurrencesOfString:@"\0" withString:@"、"],
    @"albumName": LXCommonItem(asset, AVMetadataCommonKeyAlbumName).stringValue ?: @"",
    @"interval": @(interval),
    @"size": size,
    @"ext": ext,
    @"type": encoding ?: ext,
    @"bitrate": [NSString stringWithFormat:@"%.0f", rate / 1000],
  });
}

RCT_EXPORT_METHOD(readPic:(NSString *)filePath
                  cacheDir:(NSString *)cacheDir
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)
{
  AVURLAsset *asset = LXLocalAsset(filePath, reject);
  if (!asset) return;
  NSURL *directory = LXFileURL(cacheDir);
  if (!directory) {
    reject(@"E_INVALID_PATH", @"Expected a local cover cache directory", nil);
    return;
  }
  NSData *artwork = LXCommonItem(asset, AVMetadataCommonKeyArtwork).dataValue;
  if (!artwork.length) {
    resolve(nil);
    return;
  }
  if (artwork.length < 2 || memcmp(artwork.bytes, "\xff\xd8", 2) != 0) {
    UIImage *image = [UIImage imageWithData:artwork];
    artwork = image ? UIImageJPEGRepresentation(image, 0.95) : nil;
    if (!artwork) {
      reject(@"E_ARTWORK_DECODE", @"Cannot decode embedded cover", nil);
      return;
    }
  }
  NSString *name = [[LXCryptoModule md5HexFromString:asset.URL.path] stringByAppendingPathExtension:@"jpg"];
  NSURL *output = [directory URLByAppendingPathComponent:name];
  NSError *error = nil;
  if (![[NSFileManager defaultManager] createDirectoryAtURL:directory withIntermediateDirectories:YES attributes:nil error:&error] ||
      ![artwork writeToURL:output options:NSDataWritingAtomic error:&error]) {
    reject(@"E_ARTWORK_WRITE", error.localizedDescription, error);
    return;
  }
  resolve(output.path);
}

RCT_EXPORT_METHOD(readLyric:(NSString *)filePath
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)
{
  AVURLAsset *asset = LXLocalAsset(filePath, reject);
  if (!asset) return;
  NSString *lyric = asset.lyrics;
  if (!lyric.length) {
    for (AVMetadataItem *item in asset.metadata) {
      if ([item.identifier isEqualToString:AVMetadataIdentifierID3MetadataUnsynchronizedLyric] ||
          [item.identifier isEqualToString:AVMetadataIdentifieriTunesMetadataLyrics]) {
        lyric = item.stringValue;
        if (lyric.length) break;
      }
    }
  }
  resolve(lyric.length ? lyric : nil);
}

RCT_EXPORT_METHOD(writeMetadata:(NSString *)filePath
                  metadata:(NSDictionary *)metadata
                  isOverwrite:(BOOL)isOverwrite
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)
{
  reject(@"E_UNSUPPORTED", @"Writing audio metadata is not supported on iOS", nil);
}

RCT_EXPORT_METHOD(writePic:(NSString *)filePath
                  picPath:(NSString *)picPath
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)
{
  reject(@"E_UNSUPPORTED", @"Writing embedded covers is not supported on iOS", nil);
}

RCT_EXPORT_METHOD(writeLyric:(NSString *)filePath
                  lyric:(NSString *)lyric
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)
{
  reject(@"E_UNSUPPORTED", @"Writing embedded lyrics is not supported on iOS", nil);
}

@end
