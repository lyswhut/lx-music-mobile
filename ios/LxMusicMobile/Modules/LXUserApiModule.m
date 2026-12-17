#import "LXUserApiModule.h"
#import "LXCryptoModule.h"

#import <JavaScriptCore/JavaScriptCore.h>
#import <React/RCTUtils.h>
#include <math.h>

static NSString *const LXAPIAction = @"api-action";

static NSString *LXByteArrayJSON(NSString *base64)
{
  NSData *data = [LXCryptoModule decodeBase64:base64];
  if (!data) return @""; // The preload rejects malformed input via JSON.parse.
  // QuickJS.java serializes signed Java bytes. The preload converts them to Uint8Array.
  const int8_t *bytes = data.bytes;
  NSMutableString *json = [NSMutableString stringWithString:@"["];
  for (NSUInteger i = 0; i < data.length; i++) {
    if (i) [json appendString:@","];
    [json appendFormat:@"%d", bytes[i]];
  }
  [json appendString:@"]"];
  return json;
}

@implementation LXUserApiModule {
  dispatch_queue_t _scriptQueue;
  JSVirtualMachine *_virtualMachine;
  JSContext *_context;
  NSString *_scriptKey;
  NSString *_pendingError;
  NSMutableDictionary<NSNumber *, dispatch_source_t> *_timers;
  NSUInteger _generation;
  BOOL _didInit;
}

RCT_EXPORT_MODULE(UserApiModule)

+ (BOOL)requiresMainQueueSetup { return NO; }

- (instancetype)init
{
  if ((self = [super init])) {
    _scriptQueue = dispatch_queue_create("LXMusic.UserApi", DISPATCH_QUEUE_SERIAL);
    _timers = [NSMutableDictionary dictionary];
  }
  return self;
}

// RN dispatches exports, listener changes and invalidate to this queue. Timers use it too.
- (dispatch_queue_t)methodQueue { return _scriptQueue; }

- (NSArray<NSString *> *)supportedEvents { return @[LXAPIAction]; }

- (void)resetRuntime
{
  _generation++;
  for (dispatch_source_t timer in _timers.allValues) dispatch_source_cancel(timer);
  [_timers removeAllObjects];
  _context = nil;
  _virtualMachine = nil;
  _scriptKey = nil;
  _pendingError = nil;
  _didInit = NO;
}

- (void)log:(NSString *)message type:(NSString *)type
{
  [self sendEventWithName:LXAPIAction body:@{@"action": @"log", @"type": type, @"log": message}];
}

- (void)receiveAction:(NSString *)action key:(NSString *)key data:(NSString *)json
{
  if (![_scriptKey isEqualToString:key]) return;
  if (!json) {
    JSContext *context = JSContext.currentContext;
    context.exception = [JSValue valueWithNewErrorFromMessage:@"Action data must be JSON" inContext:context];
    return;
  }
  if ([action isEqualToString:@"init"]) {
    if (_didInit) return;
    _didInit = YES;
  }
  // userApi.ts parses this string exactly once, including string-valued cancelRequest data.
  [self sendEventWithName:LXAPIAction body:@{@"action": action, @"data": json}];
}

- (void)reportScriptError:(NSString *)message
{
  [self log:message type:@"error"];
  JSValue *callback = _context[@"__lx_native__"];
  if (callback && !callback.isUndefined) {
    [callback callWithArguments:@[_scriptKey, @"__run_error__", NSNull.null]];
  }
  if (_didInit) return;
  NSDictionary *failure = @{@"info": NSNull.null, @"status": @NO, @"errorMessage": message};
  NSData *data = [NSJSONSerialization dataWithJSONObject:failure options:0 error:NULL];
  NSString *json = [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
  [self sendEventWithName:LXAPIAction body:@{@"action": @"init", @"data": json, @"errorMessage": message}];
  [self resetRuntime];
}

- (void)recordException:(JSValue *)exception
{
  // An exception's own toString can throw. Do not re-enter the exception formatter.
  if (_pendingError) return;
  _pendingError = @"Uncaught JavaScript exception";
  NSString *message = exception.toString;
  if (message.length) _pendingError = message;
}

- (BOOL)checkException
{
  if (!_pendingError) return NO;
  [self reportScriptError:_pendingError];
  _pendingError = nil;
  return YES;
}

- (void)callScript:(NSString *)action data:(NSString *)json
{
  if (!_context) return;
  [_context[@"__lx_native__"] callWithArguments:@[_scriptKey, action, json]];
  [self checkException];
}

- (void)fireTimer:(NSNumber *)timerID generation:(NSUInteger)generation
{
  if (generation != _generation) return;
  dispatch_source_cancel(_timers[timerID]);
  [_timers removeObjectForKey:timerID];
  // The preload issues integer IDs and calls JSON.parse on the third argument.
  [self callScript:@"__set_timeout__" data:timerID.stringValue];
}

- (void)scheduleTimer:(NSNumber *)timerID milliseconds:(double)milliseconds
{
  dispatch_source_t timer = dispatch_source_create(DISPATCH_SOURCE_TYPE_TIMER, 0, 0, _scriptQueue);
  _timers[timerID] = timer;
  NSUInteger generation = _generation;
  __weak typeof(self) weakSelf = self;
  dispatch_source_set_event_handler(timer, ^{
    [weakSelf fireTimer:timerID generation:generation];
  });
  int64_t delay = isfinite(milliseconds) ? (int64_t)MIN(milliseconds, INT32_MAX) : 0;
  dispatch_source_set_timer(timer, dispatch_time(DISPATCH_TIME_NOW, delay * NSEC_PER_MSEC), DISPATCH_TIME_FOREVER, 0);
  dispatch_resume(timer);
}

- (void)installBindings
{
  __weak typeof(self) weakSelf = self;
  _context.exceptionHandler = ^(JSContext *context, JSValue *exception) {
    [weakSelf recordException:exception];
  };
  JSValue *console = [JSValue valueWithNewObjectInContext:_context];
  for (NSString *level in @[@"log", @"info", @"warn", @"error"]) {
    console[level] = ^{
      NSMutableArray *parts = [NSMutableArray array];
      for (JSValue *arg in JSContext.currentArguments) {
        NSString *part = arg.toString;
        if (!part) return; // A user-defined toString threw. The exception handler records it.
        [parts addObject:part];
      }
      [weakSelf log:[parts componentsJoinedByString:@" "] type:level];
    };
  }
  _context[@"console"] = console;
  _context[@"__lx_native_call__"] = ^(NSString *key, NSString *action, NSString *json) {
    [weakSelf receiveAction:action key:key data:json];
  };
  _context[@"__lx_native_call__set_timeout"] = ^(NSNumber *timerID, double milliseconds) {
    [weakSelf scheduleTimer:timerID milliseconds:milliseconds];
  };
  _context[@"__lx_native_call__utils_str2b64"] = ^NSString *(NSString *text) {
    return [[text dataUsingEncoding:NSUTF8StringEncoding] base64EncodedStringWithOptions:0];
  };
  _context[@"__lx_native_call__utils_b642buf"] = ^NSString *(NSString *base64) {
    return LXByteArrayJSON(base64);
  };
  _context[@"__lx_native_call__utils_str2md5"] = ^NSString *(NSString *encoded) {
    NSString *text = [encoded stringByReplacingOccurrencesOfString:@"+" withString:@" "].stringByRemovingPercentEncoding;
    return text ? [LXCryptoModule md5HexFromString:text] : @"";
  };
  _context[@"__lx_native_call__utils_aes_encrypt"] = ^NSString *(NSString *text, NSString *key, NSString *iv, NSString *mode) {
    return [LXCryptoModule aesEncryptBase64:text key:key iv:iv mode:mode];
  };
  _context[@"__lx_native_call__utils_rsa_encrypt"] = ^NSString *(NSString *text, NSString *key, NSString *padding) {
    return [LXCryptoModule rsaEncryptBase64:text key:key padding:padding];
  };
}

RCT_EXPORT_METHOD(loadScript:(NSDictionary *)data)
{
  [self resetRuntime];
  NSString *script = data[@"script"];
  if (![script isKindOfClass:NSString.class]) {
    [self reportScriptError:@"Missing user script"];
    return;
  }
  NSBundle *bundle = NSBundle.mainBundle;
  NSURL *url = [bundle URLForResource:@"user-api-preload" withExtension:@"js" subdirectory:@"script"]
            ?: [bundle URLForResource:@"user-api-preload" withExtension:@"js"];
  NSError *error = nil;
  NSString *preload = url ? [NSString stringWithContentsOfURL:url encoding:NSUTF8StringEncoding error:&error] : nil;
  if (!preload) {
    [self reportScriptError:error.localizedDescription ?: @"Missing user-api-preload.js"];
    return;
  }

  _scriptKey = NSUUID.UUID.UUIDString;
  _virtualMachine = [JSVirtualMachine new];
  _context = [[JSContext alloc] initWithVirtualMachine:_virtualMachine];
  [self installBindings];
  [_context evaluateScript:preload withSourceURL:url];
  if ([self checkException]) return;
  JSValue *setup = _context[@"lx_setup"];
  if (setup.isUndefined) {
    [self reportScriptError:@"Missing lx_setup in user-api-preload.js"];
    return;
  }
  [setup callWithArguments:@[
    _scriptKey, RCTNilIfNull(data[@"id"]) ?: @"", RCTNilIfNull(data[@"name"]) ?: @"Unknown",
    RCTNilIfNull(data[@"description"]) ?: @"", RCTNilIfNull(data[@"version"]) ?: @"",
    RCTNilIfNull(data[@"author"]) ?: @"", RCTNilIfNull(data[@"homepage"]) ?: @"", script
  ]];
  if ([self checkException]) return;
  [_context evaluateScript:script];
  [self checkException];
}

RCT_EXPORT_METHOD(sendAction:(NSString *)action data:(NSString *)data)
{
  [self callScript:action data:data];
}

RCT_EXPORT_METHOD(destroy)
{
  [self resetRuntime];
}

- (void)invalidate
{
  [self resetRuntime];
  [super invalidate];
}

@end
