import React, { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useAuth } from "../auth/AuthProvider";
import { completeOnboarding } from "../services/userService";

const C = {
  white: "#FFFFFF",
  black: "#000000",
  muted: "#777777",
  border: "#E8E8E8",
};

const FONT_BOLD = "PlusJakartaSans_700Bold";
const FONT_MEDIUM = "PlusJakartaSans_500Medium";
const FONT_DISPLAY = "Anton_400Regular";

export default function OnboardingScreen() {
  const { firebaseUser, refreshProfile } = useAuth();
  const [displayName, setDisplayName] = useState(
    firebaseUser?.displayName || firebaseUser?.email?.split("@")[0] || ""
  );
  const [handle, setHandle] = useState(
    (firebaseUser?.displayName || firebaseUser?.email?.split("@")[0] || "player")
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "")
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    setError("");
    setBusy(true);
    try {
      await completeOnboarding(firebaseUser.uid, { displayName, handle });
      await refreshProfile();
    } catch (err) {
      setError(err.message ?? "Could not finish onboarding.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <LinearGradient colors={["#C4E6F7", "#EAE7F1", "#F9D9E4"]} style={styles.fill}>
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Text style={styles.kicker}>ALMOST THERE</Text>
          <Text style={styles.logo}>SET UP YOUR PROFILE</Text>
          <Text style={styles.subtitle}>
            Pick how friends will see you in challenges and on the leaderboard.
          </Text>

          <View style={styles.card}>
            <Text style={styles.label}>Display name</Text>
            <TextInput
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="Jonathan Koh"
              autoCapitalize="words"
              style={styles.input}
            />

            <Text style={styles.label}>Handle</Text>
            <View style={styles.handleRow}>
              <Text style={styles.handlePrefix}>@</Text>
              <TextInput
                value={handle}
                onChangeText={(value) => setHandle(value.toLowerCase().replace(/[^a-z0-9_]/g, ""))}
                placeholder="jonathan"
                autoCapitalize="none"
                autoCorrect={false}
                style={[styles.input, styles.handleInput]}
              />
            </View>

            {error ? <Text style={styles.error}>{error}</Text> : null}

            <Pressable
              style={[styles.primaryBtn, busy && styles.btnDisabled]}
              disabled={busy}
              onPress={submit}
            >
              {busy ? (
                <ActivityIndicator color={C.white} />
              ) : (
                <Text style={styles.primaryBtnText}>Start challenging</Text>
              )}
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  scroll: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingVertical: 48,
  },
  kicker: { fontFamily: FONT_BOLD, fontSize: 12, letterSpacing: 2, color: C.muted, textAlign: "center" },
  logo: {
    fontFamily: FONT_DISPLAY,
    fontSize: 34,
    color: C.black,
    textAlign: "center",
    marginTop: 4,
    lineHeight: 40,
  },
  subtitle: {
    fontFamily: FONT_MEDIUM,
    fontSize: 15,
    color: C.muted,
    textAlign: "center",
    marginTop: 10,
    marginBottom: 28,
    lineHeight: 22,
  },
  card: {
    backgroundColor: C.white,
    borderRadius: 24,
    padding: 22,
    borderWidth: 1,
    borderColor: C.border,
  },
  label: { fontFamily: FONT_BOLD, fontSize: 12, color: C.muted, marginBottom: 8, letterSpacing: 0.8 },
  input: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 48,
    marginBottom: 16,
    fontFamily: FONT_MEDIUM,
    fontSize: 15,
    backgroundColor: "#FAFAFA",
  },
  handleRow: { flexDirection: "row", alignItems: "center" },
  handlePrefix: { fontFamily: FONT_BOLD, fontSize: 18, color: C.black, marginRight: 4, marginBottom: 16 },
  handleInput: { flex: 1 },
  error: { fontFamily: FONT_MEDIUM, fontSize: 13, color: "#D64545", marginBottom: 10 },
  primaryBtn: {
    backgroundColor: C.black,
    height: 50,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  primaryBtnText: { fontFamily: FONT_BOLD, fontSize: 15, color: C.white },
  btnDisabled: { opacity: 0.55 },
});
