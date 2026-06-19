// Web stub. The push-up session relies on the device camera + native ML, which
// aren't available in the browser build. Metro resolves this file on web and the
// real implementation (PushupSession.js) on iOS/Android.
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

export default function PushupSession({ onClose }) {
  return (
    <View style={styles.fill}>
      <Text style={styles.title}>Push-up tracking is phone-only</Text>
      <Text style={styles.body}>Open Notch on your iPhone to count push-ups with the camera.</Text>
      <Pressable style={styles.btn} onPress={onClose}>
        <Text style={styles.btnText}>Close</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: "#000", alignItems: "center", justifyContent: "center", padding: 32 },
  title: { color: "#fff", fontFamily: "PlusJakartaSans_700Bold", fontSize: 20, textAlign: "center" },
  body: { color: "rgba(255,255,255,0.7)", fontFamily: "PlusJakartaSans_500Medium", fontSize: 14, textAlign: "center", marginTop: 10, maxWidth: 280, lineHeight: 21 },
  btn: { marginTop: 24, backgroundColor: "#fff", paddingHorizontal: 28, height: 50, borderRadius: 25, alignItems: "center", justifyContent: "center" },
  btnText: { fontFamily: "PlusJakartaSans_700Bold", color: "#000", fontSize: 15 },
});
