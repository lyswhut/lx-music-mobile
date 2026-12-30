#import <React/RCTBridgeModule.h>

NS_ASSUME_NONNULL_BEGIN

@interface LXCryptoModule : NSObject <RCTBridgeModule>

+ (nullable NSData *)decodeBase64:(NSString *)text;
+ (NSString *)aesEncryptBase64:(NSString *)text key:(NSString *)key iv:(NSString *)iv mode:(NSString *)mode;
+ (NSString *)rsaEncryptBase64:(NSString *)text key:(NSString *)key padding:(NSString *)padding;
+ (NSString *)md5HexFromString:(NSString *)text;

@end

NS_ASSUME_NONNULL_END
