#import <React/RCTComponent.h>
#import <React/RCTTouchHandler.h>
#import <React/RCTViewManager.h>
#import <math.h>

@interface LXSwipeRow : UIView <UIGestureRecognizerDelegate>
@property (nonatomic) CGFloat threshold;
@property (nonatomic, copy) RCTDirectEventBlock onSwipeLeft;
@property (nonatomic, copy) RCTDirectEventBlock onSwipeRight;
@end

@implementation LXSwipeRow {
  NSInteger _armed;
}

- (instancetype)initWithFrame:(CGRect)frame
{
  if ((self = [super initWithFrame:frame])) {
    UIPanGestureRecognizer *pan = [[UIPanGestureRecognizer alloc] initWithTarget:self action:@selector(drag:)];
    pan.maximumNumberOfTouches = 1;
    pan.delegate = self;
    [self addGestureRecognizer:pan];
  }
  return self;
}

- (BOOL)gestureRecognizerShouldBegin:(UIGestureRecognizer *)gesture
{
  CGPoint velocity = [(UIPanGestureRecognizer *)gesture velocityInView:self];
  return fabs(velocity.x) > 1.5 * fabs(velocity.y) && (velocity.x > 0 ? _onSwipeRight : _onSwipeLeft);
}

// Let the row choose its axis before the parent list or page starts moving.
- (BOOL)gestureRecognizer:(UIGestureRecognizer *)gesture
    shouldBeRequiredToFailByGestureRecognizer:(UIGestureRecognizer *)other
{
  return [other isKindOfClass:UIPanGestureRecognizer.class] &&
      ![other isKindOfClass:UIScreenEdgePanGestureRecognizer.class] &&
      [self isDescendantOfView:other.view];
}

- (void)drag:(UIPanGestureRecognizer *)pan
{
  UIView *content = self.subviews.firstObject;
  if (pan.state == UIGestureRecognizerStateBegan) {
    // RN's root touch handler otherwise also delivers a press to the song.
    for (UIView *parent = self.superview; parent; parent = parent.superview) {
      for (UIGestureRecognizer *recognizer in parent.gestureRecognizers) {
        if ([recognizer isKindOfClass:RCTTouchHandler.class]) [(RCTTouchHandler *)recognizer cancel];
      }
    }
    [content.layer removeAnimationForKey:@"transform"];
  }

  CGFloat dx = [pan translationInView:self].x;
  RCTDirectEventBlock action = dx > 0 ? _onSwipeRight : _onSwipeLeft;
  CGFloat distance = action ? fabs(dx) : 0;
  if (pan.state == UIGestureRecognizerStateBegan || pan.state == UIGestureRecognizerStateChanged) {
    NSInteger direction = distance >= _threshold ? (dx > 0 ? 1 : -1) : 0;
    if (direction && direction != _armed) [[UISelectionFeedbackGenerator new] selectionChanged];
    _armed = direction;
    CGFloat drag = distance <= _threshold ? distance : _threshold + 32 * (1 - exp((_threshold - distance) / 48));
    content.transform = CGAffineTransformMakeTranslation(copysign(drag, dx), 0);
    return;
  }

  _armed = 0;
  [UIView animateWithDuration:UIAccessibilityIsReduceMotionEnabled() ? 0 : 0.28
                        delay:0 usingSpringWithDamping:0.87 initialSpringVelocity:0
                      options:UIViewAnimationOptionAllowUserInteraction | UIViewAnimationOptionBeginFromCurrentState
                   animations:^{ content.transform = CGAffineTransformIdentity; } completion:nil];
  if (pan.state == UIGestureRecognizerStateEnded && action && distance >= _threshold) action(@{});
}

@end

@interface LXSwipeRowManager : RCTViewManager
@end

@implementation LXSwipeRowManager
RCT_EXPORT_MODULE(LXSwipeRow)
RCT_EXPORT_VIEW_PROPERTY(threshold, CGFloat)
RCT_EXPORT_VIEW_PROPERTY(onSwipeLeft, RCTDirectEventBlock)
RCT_EXPORT_VIEW_PROPERTY(onSwipeRight, RCTDirectEventBlock)

- (UIView *)view
{
  return [LXSwipeRow new];
}
@end
