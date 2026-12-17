#import "LXCryptoModule.h"

#import <CommonCrypto/CommonCryptor.h>
#import <CommonCrypto/CommonDigest.h>
#import <React/RCTLog.h>
#import <Security/Security.h>
#include <string.h>

// rsaEncryption AlgorithmIdentifier, including its NULL parameters.
static const uint8_t LXRSAAlgorithm[] = {
  0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00
};

static NSData *LXDER(uint8_t tag, NSData *value)
{
  NSUInteger length = value.length;
  uint8_t header[2 + sizeof(length)] = {tag, 0};
  NSUInteger count = 0;
  if (length < 128) {
    header[1] = (uint8_t)length;
  } else {
    for (NSUInteger n = length; n; n >>= 8) count++;
    header[1] = 0x80 | (uint8_t)count;
    for (NSUInteger i = 0; i < count; i++) header[2 + i] = (uint8_t)(length >> (8 * (count - i - 1)));
  }
  NSMutableData *der = [NSMutableData dataWithBytes:header length:2 + count];
  [der appendData:value];
  return der;
}

static NSString *LXExportKey(NSData *pkcs1, BOOL privateKey)
{
  NSMutableData *body = [NSMutableData data];
  if (privateKey) [body appendBytes:"\x02\x01\x00" length:3]; // PKCS#8 version 0
  [body appendBytes:LXRSAAlgorithm length:sizeof(LXRSAAlgorithm)];
  if (privateKey) {
    [body appendData:LXDER(0x04, pkcs1)];
  } else {
    NSMutableData *bits = [NSMutableData dataWithLength:1]; // SPKI BIT STRING has zero unused bits.
    [bits appendData:pkcs1];
    [body appendData:LXDER(0x03, bits)];
  }
  NSString *base64 = [LXDER(0x30, body) base64EncodedStringWithOptions:
                      NSDataBase64Encoding76CharacterLineLength | NSDataBase64EncodingEndLineWithLineFeed];
  // crypto.ts appends the PEM footer directly to Android's Base64.DEFAULT output.
  return [base64 stringByAppendingString:@"\n"];
}

static NSData *LXReadDER(NSData *data, NSUInteger *offset, uint8_t tag)
{
  const uint8_t *bytes = data.bytes;
  NSUInteger pos = *offset;
  if (pos > data.length || data.length - pos < 2 || bytes[pos++] != tag) return nil;
  NSUInteger length = bytes[pos++];
  if (length & 0x80) {
    NSUInteger count = length & 0x7f;
    if (!count || count > sizeof(length) || count > data.length - pos) return nil;
    length = 0;
    while (count--) length = (length << 8) | bytes[pos++];
  }
  if (length > data.length - pos) return nil;
  *offset = pos + length;
  return [data subdataWithRange:NSMakeRange(pos, length)];
}

static NSData *LXPKCS1Key(NSString *key, BOOL privateKey)
{
  if ([key containsString:@"-----"]) {
    key = [key stringByReplacingOccurrencesOfString:@"-----(BEGIN|END) (RSA )?(PUBLIC|PRIVATE) KEY-----"
                                        withString:@"" options:NSRegularExpressionSearch range:NSMakeRange(0, key.length)];
  }
  NSData *der = [LXCryptoModule decodeBase64:key];
  NSUInteger offset = 0;
  NSData *body = LXReadDER(der, &offset, 0x30);
  if (!body || offset != der.length) return nil;
  offset = 0;
  if (privateKey && !LXReadDER(body, &offset, 0x02)) return nil; // version
  if (offset >= body.length) return nil;
  // In PKCS#1 the modulus follows immediately. Wrapped keys start with an AlgorithmIdentifier.
  if (((const uint8_t *)body.bytes)[offset] == 0x02) return der;
  NSData *algorithm = LXReadDER(body, &offset, 0x30);
  const size_t oidLength = sizeof(LXRSAAlgorithm) - 4; // Skip the sequence header and trailing NULL.
  if (algorithm.length < oidLength || memcmp(algorithm.bytes, LXRSAAlgorithm + 2, oidLength) != 0) return nil;
  if (privateKey) return LXReadDER(body, &offset, 0x04);
  NSData *bits = LXReadDER(body, &offset, 0x03);
  if (bits.length < 2 || ((const uint8_t *)bits.bytes)[0] != 0) return nil;
  return [bits subdataWithRange:NSMakeRange(1, bits.length - 1)];
}

// The Android bridge returns an empty string on cipher failure, including for synchronous calls.
static NSString *LXCryptoFailure(NSString *message)
{
  RCTLogWarn(@"CryptoModule: %@", message);
  return @"";
}

static NSString *LXCryptoResult(NSData *result, BOOL encrypt)
{
  if (encrypt) return [result base64EncodedStringWithOptions:0];
  return [[NSString alloc] initWithData:result encoding:NSUTF8StringEncoding] ?: LXCryptoFailure(@"Invalid UTF-8");
}

static NSString *LXCryptRSA(NSString *text, NSString *key, NSString *padding, BOOL encrypt)
{
  SecKeyAlgorithm algorithm;
  if ([padding isEqualToString:@"RSA/ECB/OAEPWithSHA1AndMGF1Padding"]) {
    algorithm = kSecKeyAlgorithmRSAEncryptionOAEPSHA1;
  } else if ([padding isEqualToString:@"RSA/ECB/NoPadding"]) {
    algorithm = kSecKeyAlgorithmRSAEncryptionRaw;
  } else {
    return LXCryptoFailure(@"Unsupported RSA padding");
  }

  NSData *input = [LXCryptoModule decodeBase64:text];
  NSData *pkcs1 = LXPKCS1Key(key, !encrypt);
  if (!input || !pkcs1) return LXCryptoFailure(@"Invalid RSA input or key encoding");
  NSDictionary *attributes = @{
    (__bridge id)kSecAttrKeyType: (__bridge id)kSecAttrKeyTypeRSA,
    (__bridge id)kSecAttrKeyClass: (__bridge id)(encrypt ? kSecAttrKeyClassPublic : kSecAttrKeyClassPrivate)
  };
  CFErrorRef error = NULL;
  SecKeyRef rsa = SecKeyCreateWithData((__bridge CFDataRef)pkcs1, (__bridge CFDictionaryRef)attributes, &error);
  if (!rsa) return LXCryptoFailure([CFBridgingRelease(error) localizedDescription]);

  size_t blockSize = SecKeyGetBlockSize(rsa);
  if (algorithm == kSecKeyAlgorithmRSAEncryptionRaw && input.length < blockSize) {
    NSMutableData *padded = [NSMutableData dataWithLength:blockSize - input.length];
    [padded appendData:input];
    input = padded;
  }
  CFDataRef output = encrypt
    ? SecKeyCreateEncryptedData(rsa, algorithm, (__bridge CFDataRef)input, &error)
    : SecKeyCreateDecryptedData(rsa, algorithm, (__bridge CFDataRef)input, &error);
  CFRelease(rsa);
  if (!output) return LXCryptoFailure([CFBridgingRelease(error) localizedDescription]);
  return LXCryptoResult(CFBridgingRelease(output), encrypt);
}

static NSString *LXCryptAES(NSString *text, NSString *key, NSString *iv, NSString *mode, CCOperation operation)
{
  NSData *input = [LXCryptoModule decodeBase64:text];
  NSData *keyData = [LXCryptoModule decodeBase64:key];
  if (!input || !keyData) return LXCryptoFailure(@"Invalid AES input or key encoding");
  CCOptions options = kCCOptionPKCS7Padding;
  uint8_t vector[kCCBlockSizeAES128] = {0};
  if ([mode isEqualToString:@"AES/CBC/PKCS7Padding"]) {
    if (iv.length) {
      NSData *ivData = [LXCryptoModule decodeBase64:iv];
      if (!ivData) return LXCryptoFailure(@"Invalid AES IV encoding");
      [ivData getBytes:vector length:MIN(ivData.length, sizeof(vector))];
    } else if (operation == kCCDecrypt || SecRandomCopyBytes(kSecRandomDefault, sizeof(vector), vector) != errSecSuccess) {
      return LXCryptoFailure(@"Missing AES CBC IV");
    }
  } else if ([mode isEqualToString:@"AES"] && !iv.length) {
    // Cipher.getInstance("AES") uses ECB with PKCS#5/7 padding despite the JS enum name.
    options |= kCCOptionECBMode;
  } else {
    return LXCryptoFailure(@"Unsupported AES mode or IV");
  }

  NSMutableData *output = [NSMutableData dataWithLength:input.length + kCCBlockSizeAES128];
  size_t written = 0;
  CCCryptorStatus status = CCCrypt(operation, kCCAlgorithmAES, options, keyData.bytes, keyData.length, vector,
                                  input.bytes, input.length, output.mutableBytes, output.length, &written);
  if (status != kCCSuccess) return LXCryptoFailure([NSString stringWithFormat:@"AES error %d", (int)status]);
  output.length = written;
  return LXCryptoResult(output, operation == kCCEncrypt);
}

static NSString *LXHex(const unsigned char *digest, size_t length)
{
  NSMutableString *result = [NSMutableString stringWithCapacity:length * 2];
  for (size_t i = 0; i < length; i++) [result appendFormat:@"%02x", digest[i]];
  return result;
}

@implementation LXCryptoModule

RCT_EXPORT_MODULE(CryptoModule)

+ (BOOL)requiresMainQueueSetup { return NO; }

+ (NSData *)decodeBase64:(NSString *)text
{
  NSCharacterSet *whitespace = NSCharacterSet.whitespaceAndNewlineCharacterSet;
  if ([text rangeOfCharacterFromSet:whitespace].location != NSNotFound) {
    text = [[text componentsSeparatedByCharactersInSet:whitespace] componentsJoinedByString:@""];
  }
  // Android accepts unpadded Base64 as well.
  switch (text.length % 4) {
    case 1: return nil;
    case 2: text = [text stringByAppendingString:@"=="]; break;
    case 3: text = [text stringByAppendingString:@"="]; break;
  }
  return [[NSData alloc] initWithBase64EncodedString:text options:0];
}

+ (NSString *)md5HexFromString:(NSString *)text
{
  NSData *bytes = [text dataUsingEncoding:NSUTF8StringEncoding];
  unsigned char digest[CC_MD5_DIGEST_LENGTH];
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-declarations"
  CC_MD5(bytes.bytes, (CC_LONG)bytes.length, digest);
#pragma clang diagnostic pop
  return LXHex(digest, sizeof(digest));
}

+ (NSString *)aesEncryptBase64:(NSString *)text key:(NSString *)key iv:(NSString *)iv mode:(NSString *)mode
{
  return LXCryptAES(text, key, iv, mode, kCCEncrypt);
}

+ (NSString *)rsaEncryptBase64:(NSString *)text key:(NSString *)key padding:(NSString *)padding
{
  return LXCryptRSA(text, key, padding, YES);
}

RCT_EXPORT_METHOD(generateRsaKey:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  NSDictionary *attributes = @{
    (__bridge id)kSecAttrKeyType: (__bridge id)kSecAttrKeyTypeRSA,
    (__bridge id)kSecAttrKeySizeInBits: @2048
  };
  CFErrorRef error = NULL;
  SecKeyRef privateKey = SecKeyCreateRandomKey((__bridge CFDictionaryRef)attributes, &error);
  SecKeyRef publicKey = privateKey ? SecKeyCopyPublicKey(privateKey) : NULL;
  NSData *publicData = publicKey ? CFBridgingRelease(SecKeyCopyExternalRepresentation(publicKey, &error)) : nil;
  NSData *privateData = publicData ? CFBridgingRelease(SecKeyCopyExternalRepresentation(privateKey, &error)) : nil;
  if (publicKey) CFRelease(publicKey);
  if (privateKey) CFRelease(privateKey);
  if (!privateData) {
    reject(@"-1", @"Could not generate or export RSA key pair", CFBridgingRelease(error));
    return;
  }
  resolve(@{@"publicKey": LXExportKey(publicData, NO), @"privateKey": LXExportKey(privateData, YES)});
}

RCT_EXPORT_METHOD(sha1:(NSString *)text resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  NSData *bytes = [text dataUsingEncoding:NSUTF8StringEncoding];
  unsigned char digest[CC_SHA1_DIGEST_LENGTH];
  CC_SHA1(bytes.bytes, (CC_LONG)bytes.length, digest);
  resolve(LXHex(digest, sizeof(digest)));
}

RCT_EXPORT_METHOD(rsaEncrypt:(NSString *)text key:(NSString *)key padding:(NSString *)padding
                  resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  resolve([LXCryptoModule rsaEncryptBase64:text key:key padding:padding]);
}

RCT_EXPORT_METHOD(rsaDecrypt:(NSString *)text key:(NSString *)key padding:(NSString *)padding
                  resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  resolve(LXCryptRSA(text, key, padding, NO));
}

RCT_EXPORT_BLOCKING_SYNCHRONOUS_METHOD(rsaEncryptSync:(NSString *)text key:(NSString *)key padding:(NSString *)padding)
{
  return [LXCryptoModule rsaEncryptBase64:text key:key padding:padding];
}

RCT_EXPORT_BLOCKING_SYNCHRONOUS_METHOD(rsaDecryptSync:(NSString *)text key:(NSString *)key padding:(NSString *)padding)
{
  return LXCryptRSA(text, key, padding, NO);
}

RCT_EXPORT_METHOD(aesEncrypt:(NSString *)text key:(NSString *)key vi:(NSString *)vi mode:(NSString *)mode
                  resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  resolve([LXCryptoModule aesEncryptBase64:text key:key iv:vi mode:mode]);
}

RCT_EXPORT_METHOD(aesDecrypt:(NSString *)text key:(NSString *)key vi:(NSString *)vi mode:(NSString *)mode
                  resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  resolve(LXCryptAES(text, key, vi, mode, kCCDecrypt));
}

RCT_EXPORT_BLOCKING_SYNCHRONOUS_METHOD(aesEncryptSync:(NSString *)text key:(NSString *)key vi:(NSString *)vi mode:(NSString *)mode)
{
  return [LXCryptoModule aesEncryptBase64:text key:key iv:vi mode:mode];
}

RCT_EXPORT_BLOCKING_SYNCHRONOUS_METHOD(aesDecryptSync:(NSString *)text key:(NSString *)key vi:(NSString *)vi mode:(NSString *)mode)
{
  return LXCryptAES(text, key, vi, mode, kCCDecrypt);
}

@end
