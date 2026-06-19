#import <React/RCTViewManager.h>

@interface RCT_EXTERN_MODULE(PushUpCounterViewManager, RCTViewManager)

RCT_EXPORT_VIEW_PROPERTY(onRepCountChange, RCTDirectEventBlock)
RCT_EXPORT_VIEW_PROPERTY(cameraPosition, NSString)
RCT_EXPORT_VIEW_PROPERTY(active, BOOL)
RCT_EXPORT_VIEW_PROPERTY(countingEnabled, BOOL)

@end
