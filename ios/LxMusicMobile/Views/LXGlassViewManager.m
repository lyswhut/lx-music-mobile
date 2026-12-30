#import "LXGlassViewManager.h"

@interface LXGlassView : UIView
@property (nonatomic) CGFloat radius;
@property (nonatomic) BOOL live;
@property (nonatomic) BOOL onArtwork;
@property (nonatomic, copy) NSString *variant;
@property (nonatomic) BOOL pressed;
@property (nonatomic) BOOL dark;
@property (nonatomic, copy) NSString *quality;
@end

@implementation LXGlassView {
  UIVisualEffectView *_blurView;
  UIBlurEffectStyle _blurStyle;
}

- (instancetype)initWithFrame:(CGRect)frame
{
  if ((self = [super initWithFrame:frame])) {
    _blurView = [[UIVisualEffectView alloc] initWithEffect:nil];
    _blurView.clipsToBounds = YES;
    _blurView.layer.borderWidth = 1.0 / UIScreen.mainScreen.scale;
    [self addSubview:_blurView];
  }
  return self;
}

- (void)layoutSubviews
{
  [super layoutSubviews];
  _blurView.frame = self.bounds;
  _blurView.layer.cornerRadius = MIN(_radius, MIN(self.bounds.size.width, self.bounds.size.height) / 2);
}

- (UIBlurEffectStyle)materialStyle
{
  BOOL dark = _dark || _onArtwork;
  if ([_variant isEqualToString:@"dock"] || [_variant isEqualToString:@"bar"]) {
    return dark ? UIBlurEffectStyleSystemMaterialDark : UIBlurEffectStyleSystemMaterialLight;
  }
  BOOL ultraThin = _onArtwork || [_quality isEqualToString:@"standard"] || [_variant isEqualToString:@"lens"] ||
      [_variant isEqualToString:@"chip"] || [_variant isEqualToString:@"artwork"];
  if (ultraThin) {
    return dark ? UIBlurEffectStyleSystemUltraThinMaterialDark : UIBlurEffectStyleSystemUltraThinMaterialLight;
  }
  return dark ? UIBlurEffectStyleSystemThinMaterialDark : UIBlurEffectStyleSystemThinMaterialLight;
}

- (void)didSetProps:(NSArray<NSString *> *)changedProps
{
  // RCTComponentData enables touch handling after the manager creates the view.
  self.userInteractionEnabled = NO;
  if ([changedProps containsObject:@"radius"]) [self setNeedsLayout];

  UIBlurEffectStyle style = [self materialStyle];
  if (!_live || [_quality isEqualToString:@"low"]) {
    _blurView.effect = nil;
  } else if (!_blurView.effect || _blurStyle != style) {
    _blurStyle = style;
    _blurView.effect = [UIBlurEffect effectWithStyle:style];
  }

  CGFloat rim = _onArtwork ? 0.30 : (_dark ? 0.14 : 0.72);
  _blurView.layer.borderColor = [UIColor colorWithWhite:1 alpha:rim].CGColor;
  _blurView.contentView.backgroundColor = _pressed ? [UIColor colorWithWhite:1 alpha:0.12] : UIColor.clearColor;
}

@end

@implementation LXGlassViewManager

RCT_EXPORT_MODULE(LXGlassView)
RCT_EXPORT_VIEW_PROPERTY(radius, CGFloat)
RCT_EXPORT_VIEW_PROPERTY(live, BOOL)
RCT_EXPORT_VIEW_PROPERTY(onArtwork, BOOL)
RCT_EXPORT_VIEW_PROPERTY(variant, NSString)
RCT_EXPORT_VIEW_PROPERTY(pressed, BOOL)
RCT_EXPORT_VIEW_PROPERTY(dark, BOOL)
RCT_EXPORT_VIEW_PROPERTY(quality, NSString)

- (UIView *)view
{
  return [LXGlassView new];
}

@end

@implementation LXBackdropManager

RCT_EXPORT_MODULE(LXBackdrop)

- (UIView *)view
{
  return [UIView new];
}

@end
