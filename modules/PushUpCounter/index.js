import { requireNativeComponent, Platform } from "react-native";

const NativePushUpCounterView =
  Platform.OS === "ios" ? requireNativeComponent("PushUpCounterView") : null;

export function PushUpCounterView(props) {
  if (NativePushUpCounterView == null) {
    return null;
  }
  return <NativePushUpCounterView {...props} />;
}

export const isNativePushUpCounterAvailable = Platform.OS === "ios";
