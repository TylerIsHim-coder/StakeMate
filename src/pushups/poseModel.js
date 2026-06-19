// Native MoveNet loader. The model is bundled as an asset and loaded by
// react-native-fast-tflite. Keep the pure tensor decoding in poseOutput.js.
import { Asset } from "expo-asset";
import { useEffect, useState } from "react";
import { loadTensorflowModel } from "react-native-fast-tflite";

// MoveNet SinglePose Lightning expects a 192x192 image.
export const MOVENET_INPUT_SIZE = 192;

const MODEL_MODULE = require("./assets/movenet-lightning.tflite");

export function usePoseModel() {
  const [plugin, setPlugin] = useState({
    model: undefined,
    state: "loading",
  });

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const asset = Asset.fromModule(MODEL_MODULE);
        await asset.downloadAsync();

        const uri = asset.localUri ?? asset.uri;
        if (!uri) {
          throw new Error("MoveNet model asset has no URI.");
        }

        const model = await loadTensorflowModel({ url: uri }, []);
        if (!cancelled) {
          setPlugin({ model, state: "loaded" });
        }
      } catch (error) {
        console.error("Failed to load MoveNet model:", error);
        if (!cancelled) {
          setPlugin({ model: undefined, state: "error", error });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  return plugin;
}
