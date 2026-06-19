/** @type {import('expo/config').ExpoConfig} */
module.exports = {
  expo: {
    name: "Notch",
    slug: "notch",
    version: "1.0.0",
    orientation: "portrait",
    userInterfaceStyle: "light",
    backgroundColor: "#FFFFFF",
    scheme: "notch",
    ios: {
      bundleIdentifier: "com.notch.app",
      supportsTablet: true,
      usesAppleSignIn: true,
      googleServicesFile: "./ios/Notch/GoogleService-Info.plist",
      infoPlist: {
        NSCameraUsageDescription: "Notch uses your camera to track and count your push-ups.",
        CFBundleURLTypes: [
          {
            CFBundleURLSchemes: [
              "notch",
              "com.googleusercontent.apps.879446624230-ska6j8l3of41gd0gv7bvpcchthd0i42h",
            ],
          },
        ],
      },
    },
    web: {
      bundler: "metro",
    },
    plugins: [
      "react-native-fast-tflite",
      [
        "react-native-vision-camera",
        {
          cameraPermissionText: "Notch uses your camera to track and count your push-ups.",
          enableFrameProcessors: true,
        },
      ],
      "./plugins/withFmtConstevalFix",
      "expo-apple-authentication",
      "expo-web-browser",
    ],
    android: {
      permissions: ["android.permission.CAMERA"],
      package: "com.notch.app",
    },
    extra: {
      firebase: {
        apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? "",
        authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "",
        projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? "",
        storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET ?? "",
        messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? "",
        appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID ?? "",
        webClientId: process.env.EXPO_PUBLIC_FIREBASE_WEB_CLIENT_ID ?? "",
        iosClientId: process.env.EXPO_PUBLIC_FIREBASE_IOS_CLIENT_ID ?? "",
      },
    },
  },
};
