import React

@objc(PushUpCounterViewManager)
final class PushUpCounterViewManager: RCTViewManager {
  override static func requiresMainQueueSetup() -> Bool {
    true
  }

  override func view() -> UIView! {
    PushUpCounterView()
  }
}
