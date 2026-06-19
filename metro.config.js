const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// Bundle the MoveNet model file (react-native-fast-tflite loads it as an asset).
config.resolver.assetExts.push("tflite");

module.exports = config;
