#import "LXFileSystemModule.h"
#import "LXCryptoModule.h"

#import <React/RCTLog.h>
#import <React/RCTUtils.h>
#import <UIKit/UIKit.h>
#import <UniformTypeIdentifiers/UniformTypeIdentifiers.h>
#import <errno.h>
#import <limits.h>
#import <stdio.h>
#import <zlib.h>

static NSString *const LXFolderBookmarks = @"LXFileSystem.folderBookmarks";

static NSString *LXFilePath(NSString *path)
{
  if (![path hasPrefix:@"file://"]) return path;
  NSString *local = [path substringFromIndex:@"file://".length];
  return local.stringByRemovingPercentEncoding ?: local;
}

static NSString *LXEncodedString(NSData *data, BOOL base64)
{
  return base64 ? [data base64EncodedStringWithOptions:0]
                : [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
}

static NSArray<UTType *> *LXDocumentTypes(NSDictionary *options)
{
  NSArray *mimes = RCTNilIfNull(options[@"mimeTypes"]);
  NSString *mime = RCTNilIfNull(options[@"mimeType"]);
  if (mime) mimes = @[mime];
  NSArray *filters = mimes.count ? mimes : RCTNilIfNull(options[@"extTypes"]);
  NSMutableArray<UTType *> *types = [NSMutableArray array];
  for (NSString *value in filters) {
    UTType *type;
    if (!mimes.count) type = [UTType typeWithFilenameExtension:value];
    else if ([value isEqual:@"*/*"]) return @[UTTypeItem];
    else if ([value isEqual:@"audio/*"]) type = UTTypeAudio;
    else if ([value isEqual:@"application/json"]) type = UTTypeJSON;
    else if ([value isEqual:@"application/javascript"] || [value isEqual:@"text/javascript"]) type = UTTypeJavaScript;
    else type = [UTType typeWithMIMEType:value];
    // Providers may report custom backups (.lxmc) as generic data.
    if (!type || type.isDynamic) return @[UTTypeItem];
    [types addObject:type];
  }
  return types.count ? types : @[UTTypeItem];
}

static NSDictionary *LXImportFile(NSURL *url, NSDictionary *options, NSError **error)
{
  NSFileManager *files = NSFileManager.defaultManager;
  NSString *directory = LXFilePath(RCTNilIfNull(options[@"toPath"]));
  NSString *encoding = RCTNilIfNull(options[@"encoding"]);
  UTType *type = [UTType typeWithFilenameExtension:url.pathExtension];
  NSString *data;
  if (directory) {
    if (![files createDirectoryAtPath:directory withIntermediateDirectories:YES attributes:nil error:error]) return nil;
    data = [directory stringByAppendingPathComponent:url.lastPathComponent];
    NSURL *target = [NSURL fileURLWithPath:data];
    if ([files fileExistsAtPath:data]) {
      if (![files replaceItemAtURL:target withItemAtURL:url backupItemName:nil options:0 resultingItemURL:NULL error:error]) return nil;
    } else if (![files moveItemAtURL:url toURL:target error:error]) {
      return nil;
    }
    url = target;
  } else if (!encoding && ![type conformsToType:UTTypeText]) {
    // The picker already imported a local copy. Don't send entire audio files through the bridge.
    data = url.path;
  } else {
    NSData *contents = [NSData dataWithContentsOfURL:url options:0 error:error];
    if (!contents) return nil;
    data = LXEncodedString(contents, [encoding isEqual:@"base64"]);
    if (!data) {
      *error = [NSError errorWithDomain:NSCocoaErrorDomain code:NSFileReadInapplicableStringEncodingError userInfo:nil];
      return nil;
    }
  }
  NSDictionary *info = [files attributesOfItemAtPath:url.path error:error];
  if (!info) return nil;
  return @{@"path": url.path, @"name": url.lastPathComponent, @"data": data,
           @"type": @"file", @"isFile": @YES, @"isDirectory": @NO, @"canRead": @YES,
           @"size": info[NSFileSize], @"lastModified": @(info.fileModificationDate.timeIntervalSince1970 * 1000),
           @"mimeType": type.preferredMIMEType ?: @"application/octet-stream"};
}

@interface LXFileSystemModule () <UIDocumentPickerDelegate>
@property (nonatomic, copy) RCTPromiseResolveBlock pickerResolve;
@property (nonatomic, copy) RCTPromiseRejectBlock pickerReject;
@property (nonatomic, copy) NSDictionary *pickerOptions;
@property (nonatomic) BOOL persistFolder;
@end

@implementation LXFileSystemModule {
  NSMutableDictionary<NSString *, NSURL *> *_activeFolders;
}

RCT_EXPORT_MODULE(LXFileSystemModule)

// React Native provides a serial background queue. Only the picker runs on the main queue.
@synthesize methodQueue = _methodQueue;

+ (BOOL)requiresMainQueueSetup
{
  return NO;
}

- (instancetype)init
{
  if ((self = [super init])) {
    _activeFolders = [NSMutableDictionary dictionary];
  }
  return self;
}

- (void)dealloc
{
  for (NSURL *url in _activeFolders.allValues) [url stopAccessingSecurityScopedResource];
}

- (void)presentPicker:(NSDictionary *)options persist:(BOOL)persist
              resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(dispatch_get_main_queue(), ^{
    UIViewController *presenter = RCTPresentedViewController();
    if (self.pickerResolve || !presenter) {
      reject(@"E_PICKER", @"Cannot present the document picker", nil);
      return;
    }
    NSArray *types = options ? LXDocumentTypes(options) : @[UTTypeFolder];
    UIDocumentPickerViewController *picker = [[UIDocumentPickerViewController alloc]
        initForOpeningContentTypes:types asCopy:options != nil];
    self.pickerResolve = resolve;
    self.pickerReject = reject;
    self.pickerOptions = options;
    self.persistFolder = persist;
    picker.delegate = self;
    [presenter presentViewController:picker animated:YES completion:nil];
  });
}

RCT_EXPORT_METHOD(openDocument:(NSDictionary *)options
                  resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  [self presentPicker:options ?: @{} persist:NO resolve:resolve reject:reject];
}

RCT_EXPORT_METHOD(openDocumentTree:(BOOL)isPersist
                  resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  [self presentPicker:nil persist:isPersist resolve:resolve reject:reject];
}

static NSMutableDictionary<NSString *, NSData *> *LXBookmarks(void)
{
  return [[NSUserDefaults.standardUserDefaults dictionaryForKey:LXFolderBookmarks] mutableCopy]
    ?: [NSMutableDictionary dictionary];
}

- (BOOL)accessFolder:(NSURL *)url persist:(BOOL)persist error:(NSError **)error
{
  if (![url startAccessingSecurityScopedResource]) {
    *error = [NSError errorWithDomain:NSCocoaErrorDomain code:NSFileReadNoPermissionError
                             userInfo:@{NSFilePathErrorKey: url.path}];
    return NO;
  }
  if (persist) {
    NSData *bookmark = [url bookmarkDataWithOptions:NSURLBookmarkCreationMinimalBookmark
                     includingResourceValuesForKeys:nil relativeToURL:nil error:error];
    if (!bookmark) {
      [url stopAccessingSecurityScopedResource];
      return NO;
    }
    NSMutableDictionary *bookmarks = LXBookmarks();
    bookmarks[url.path] = bookmark;
    [NSUserDefaults.standardUserDefaults setObject:bookmarks forKey:LXFolderBookmarks];
  }
  [_activeFolders[url.path] stopAccessingSecurityScopedResource];
  _activeFolders[url.path] = url;
  return YES;
}

- (void)documentPicker:(UIDocumentPickerViewController *)controller didPickDocumentsAtURLs:(NSArray<NSURL *> *)urls
{
  RCTPromiseResolveBlock resolve = self.pickerResolve;
  RCTPromiseRejectBlock reject = self.pickerReject;
  NSDictionary *options = self.pickerOptions;
  BOOL persist = self.persistFolder;
  self.pickerResolve = nil;
  self.pickerReject = nil;
  self.pickerOptions = nil;
  NSURL *url = urls.firstObject;
  if (!url) {
    resolve(nil);
    return;
  }
  dispatch_async(self.methodQueue, ^{
    NSError *error = nil;
    if (options) {
      NSDictionary *file = LXImportFile(url, options, &error);
      if (file) resolve(file);
      else reject(@"E_IMPORT", error.localizedDescription, error);
    } else if ([self accessFolder:url persist:persist error:&error]) {
      resolve(@{@"path": url.path, @"name": url.lastPathComponent, @"type": @"directory",
                @"isFile": @NO, @"isDirectory": @YES, @"canRead": @YES});
    } else {
      reject(@"E_FOLDER", error.localizedDescription, error);
    }
  });
}

- (void)documentPickerWasCancelled:(UIDocumentPickerViewController *)controller
{
  [self documentPicker:controller didPickDocumentsAtURLs:@[]];
}

RCT_EXPORT_METHOD(releasePersistableUriPermission:(NSString *)path
                  resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  NSString *key = LXFilePath(path);
  NSMutableDictionary *bookmarks = LXBookmarks();
  [bookmarks removeObjectForKey:key];
  [NSUserDefaults.standardUserDefaults setObject:bookmarks forKey:LXFolderBookmarks];
  [_activeFolders[key] stopAccessingSecurityScopedResource];
  [_activeFolders removeObjectForKey:key];
  resolve(nil);
}

RCT_EXPORT_METHOD(getPersistedUriPermissions:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  NSDictionary *bookmarks = LXBookmarks();
  NSMutableArray *paths = [NSMutableArray array];
  for (NSString *key in bookmarks) {
    if (_activeFolders[key]) {
      [paths addObject:key];
      continue;
    }
    BOOL stale = NO;
    NSError *error = nil;
    NSURL *url = [NSURL URLByResolvingBookmarkData:bookmarks[key] options:0 relativeToURL:nil
                              bookmarkDataIsStale:&stale error:&error];
    BOOL moved = ![key isEqual:url.path];
    if (!url || ![self accessFolder:url persist:stale || moved error:&error]) {
      // Revoked and offline providers must not hide the other authorized folders.
      RCTLogWarn(@"Cannot restore folder %@: %@", key, error.localizedDescription);
      continue;
    }
    if (moved) {
      NSMutableDictionary *updated = LXBookmarks();
      [updated removeObjectForKey:key];
      [NSUserDefaults.standardUserDefaults setObject:updated forKey:LXFolderBookmarks];
    }
    [paths addObject:url.path];
  }
  resolve(paths);
}

static NSError *LXFileError(void)
{
  return [NSError errorWithDomain:NSPOSIXErrorDomain code:errno userInfo:nil];
}

static NSError *LXStreamGzip(NSString *source, NSString *target, BOOL compress)
{
  if (!source.isAbsolutePath || !target.isAbsolutePath) return RCTErrorWithMessage(@"Expected absolute file paths");
  NSString *directory = target.stringByDeletingLastPathComponent;
  NSFileManager *files = NSFileManager.defaultManager;
  NSError *error = nil;
  if (![files createDirectoryAtPath:directory withIntermediateDirectories:YES attributes:nil error:&error]) return error;

  // Publish only complete files, including when replacing an existing backup.
  NSString *output = [directory stringByAppendingPathComponent:NSUUID.UUID.UUIDString];
  gzFile gzip = compress ? gzopen(output.fileSystemRepresentation, "wb") : gzopen(source.fileSystemRepresentation, "rb");
  if (!gzip) return LXFileError();
  FILE *plain = compress ? fopen(source.fileSystemRepresentation, "rb") : fopen(output.fileSystemRepresentation, "wb");
  unsigned char buffer[32768];
  if (!plain) {
    error = LXFileError();
  } else if (compress) {
    size_t count;
    while ((count = fread(buffer, 1, sizeof(buffer), plain)) > 0) {
      if (gzwrite(gzip, buffer, (unsigned int)count) != (int)count) {
        error = RCTErrorWithMessage(@(gzerror(gzip, NULL)));
        break;
      }
    }
    if (ferror(plain)) error = LXFileError();
  } else if (gzdirect(gzip)) {
    // gzread otherwise copies non-gzip input verbatim.
    error = RCTErrorWithMessage(@"Expected a gzip file");
  } else {
    int count;
    while ((count = gzread(gzip, buffer, sizeof(buffer))) > 0) {
      if (fwrite(buffer, 1, count, plain) != (size_t)count) {
        error = LXFileError();
        break;
      }
    }
    if (count < 0) error = RCTErrorWithMessage(@(gzerror(gzip, NULL)));
  }
  if (plain && fclose(plain) != 0 && !error) error = LXFileError();
  int status = gzclose(gzip);
  if (status != Z_OK && !error) error = RCTErrorWithMessage(@(zError(status)));
  if (!error && rename(output.fileSystemRepresentation, target.fileSystemRepresentation) != 0) error = LXFileError();
  if (error) [files removeItemAtPath:output error:NULL];
  return error;
}

RCT_EXPORT_METHOD(gzipFile:(NSString *)path toPath:(NSString *)toPath
                  resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  NSError *error = LXStreamGzip(LXFilePath(path), LXFilePath(toPath), YES);
  if (error) reject(@"E_GZIP", error.localizedDescription, error);
  else resolve(nil);
}

RCT_EXPORT_METHOD(unGzipFile:(NSString *)path toPath:(NSString *)toPath
                  resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  NSError *error = LXStreamGzip(LXFilePath(path), LXFilePath(toPath), NO);
  if (error) reject(@"E_GUNZIP", error.localizedDescription, error);
  else resolve(nil);
}

static void LXGzipString(NSString *data, NSString *encoding, BOOL compress,
                         RCTPromiseResolveBlock resolve, RCTPromiseRejectBlock reject)
{
  // The compressed side is always Base64. The encoding describes the uncompressed bytes.
  BOOL base64 = [encoding isEqual:@"base64"];
  __attribute__((objc_precise_lifetime)) NSData *input = compress && !base64
    ? [data dataUsingEncoding:NSUTF8StringEncoding]
    : [LXCryptoModule decodeBase64:data];
  if (!input || input.length > UINT_MAX) {
    reject(@"E_ENCODING", @"Invalid or oversized gzip input", nil);
    return;
  }
  z_stream stream = {0};
  int status = compress ? deflateInit2(&stream, Z_DEFAULT_COMPRESSION, Z_DEFLATED, 15 + 16, 8, Z_DEFAULT_STRATEGY)
                        : inflateInit2(&stream, 15 + 16);
  if (status != Z_OK) {
    reject(@"E_ZLIB", @(zError(status)), nil);
    return;
  }
  stream.next_in = (Bytef *)input.bytes;
  stream.avail_in = (uInt)input.length;
  NSMutableData *output = [NSMutableData data];
  unsigned char buffer[32768];
  do {
    stream.next_out = buffer;
    stream.avail_out = sizeof(buffer);
    status = compress ? deflate(&stream, Z_FINISH) : inflate(&stream, Z_NO_FLUSH);
    [output appendBytes:buffer length:sizeof(buffer) - stream.avail_out];
    if (!compress && status == Z_STREAM_END && stream.avail_in) status = inflateReset(&stream);
  } while (status == Z_OK);
  if (compress) deflateEnd(&stream);
  else inflateEnd(&stream);
  if (status != Z_STREAM_END) {
    reject(@"E_ZLIB", @(zError(status)), nil);
    return;
  }
  NSString *result = LXEncodedString(output, compress || base64);
  if (result) resolve(result);
  else reject(@"E_ENCODING", @"Decompressed data is not UTF-8", nil);
}

RCT_EXPORT_METHOD(gzipString:(NSString *)data encoding:(NSString *)encoding
                  resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  LXGzipString(data, encoding, YES, resolve, reject);
}

RCT_EXPORT_METHOD(unGzipString:(NSString *)data encoding:(NSString *)encoding
                  resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  LXGzipString(data, encoding, NO, resolve, reject);
}

@end
