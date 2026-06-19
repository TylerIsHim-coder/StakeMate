import React, { useEffect, useState } from "react";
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
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Google from "expo-auth-session/providers/google";
import * as WebBrowser from "expo-web-browser";
import {
  signInWithApple,
  signInWithEmail,
  signInWithGoogleIdToken,
  signUpWithEmail,
} from "../firebase/authActions";
import { getGoogleClientIds, isFirebaseConfigured } from "../firebase/config";

WebBrowser.maybeCompleteAuthSession();

function GoogleSignInButton({ webClientId, iosClientId, busy, onError, setBusy }) {
  const [googleRequest, googleResponse, promptGoogleSignIn] = Google.useIdTokenAuthRequest({
    webClientId,
    iosClientId: iosClientId || undefined,
  });

  useEffect(() => {
    if (googleResponse?.type !== "success") return;
    const idToken = googleResponse.params.id_token;
    if (!idToken) {
      onError("Google sign-in did not return an ID token.");
      return;
    }
    setBusy(true);
    signInWithGoogleIdToken(idToken)
      .catch((err) => onError(err.message ?? "Google sign-in failed."))
      .finally(() => setBusy(false));
  }, [googleResponse, onError, setBusy]);

  return (
    <Pressable
      style={[styles.socialBtn, !googleRequest && styles.btnDisabled]}
      disabled={busy || !googleRequest}
      onPress={() => promptGoogleSignIn()}
    >
      <Ionicons name="logo-google" size={18} color={C.black} />
      <Text style={styles.socialBtnText}>Continue with Google</Text>
    </Pressable>
  );
}

function GoogleSignInUnavailableButton() {
  return (
    <Pressable style={[styles.socialBtn, styles.btnDisabled]} disabled>
      <Ionicons name="logo-google" size={18} color={C.black} />
      <Text style={styles.socialBtnText}>Google sign-in unavailable on web</Text>
    </Pressable>
  );
}

const C = {
  white: "#FFFFFF",
  black: "#000000",
  muted: "#777777",
  border: "#E8E8E8",
};

const FONT_BOLD = "PlusJakartaSans_700Bold";
const FONT_MEDIUM = "PlusJakartaSans_500Medium";
const FONT_DISPLAY = "Anton_400Regular";

export default function SignInScreen() {
  const [mode, setMode] = useState("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const { webClientId, iosClientId } = getGoogleClientIds();

  const submitEmail = async () => {
    setError("");
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "signup") {
        await signUpWithEmail(email, password, displayName);
      } else {
        await signInWithEmail(email, password);
      }
    } catch (err) {
      setError(err.message ?? "Could not sign in.");
    } finally {
      setBusy(false);
    }
  };

  const onApplePress = async () => {
    setError("");
    setBusy(true);
    try {
      await signInWithApple();
    } catch (err) {
      if (err.code !== "ERR_REQUEST_CANCELED") {
        setError(err.message ?? "Apple sign-in failed.");
      }
    } finally {
      setBusy(false);
    }
  };

  if (!isFirebaseConfigured()) {
    return (
      <View style={styles.centered}>
        <Text style={styles.title}>Firebase not configured</Text>
        <Text style={styles.subtitle}>
          Copy `.env.example` to `.env`, add your Firebase web app keys, then restart Expo.
        </Text>
      </View>
    );
  }

  return (
    <LinearGradient colors={["#C4E6F7", "#EAE7F1", "#F9D9E4"]} style={styles.fill}>
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Text style={styles.kicker}>WELCOME TO</Text>
          <Text style={styles.logo}>NOTCH</Text>
          <Text style={styles.subtitle}>Challenge friends. Track wins. Put money on it.</Text>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>{mode === "signup" ? "Create account" : "Sign in"}</Text>

            {mode === "signup" ? (
              <TextInput
                value={displayName}
                onChangeText={setDisplayName}
                placeholder="Display name"
                autoCapitalize="words"
                style={styles.input}
              />
            ) : null}

            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="Email"
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              style={styles.input}
            />
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="Password"
              secureTextEntry
              autoComplete={mode === "signup" ? "new-password" : "password"}
              style={styles.input}
            />

            {error ? <Text style={styles.error}>{error}</Text> : null}

            <Pressable
              style={[styles.primaryBtn, busy && styles.btnDisabled]}
              disabled={busy}
              onPress={submitEmail}
            >
              {busy ? (
                <ActivityIndicator color={C.white} />
              ) : (
                <Text style={styles.primaryBtnText}>
                  {mode === "signup" ? "Create account" : "Sign in with email"}
                </Text>
              )}
            </Pressable>

            <Pressable
              onPress={() => {
                setMode(mode === "signup" ? "signin" : "signup");
                setError("");
              }}
              style={styles.switchMode}
            >
              <Text style={styles.switchModeText}>
                {mode === "signup" ? "Already have an account? Sign in" : "New here? Create an account"}
              </Text>
            </Pressable>

            <View style={styles.dividerRow}>
              <View style={styles.divider} />
              <Text style={styles.dividerText}>OR</Text>
              <View style={styles.divider} />
            </View>

            {webClientId ? (
              <GoogleSignInButton
                webClientId={webClientId}
                iosClientId={iosClientId}
                busy={busy}
                onError={setError}
                setBusy={setBusy}
              />
            ) : Platform.OS === "web" ? (
              <GoogleSignInUnavailableButton />
            ) : null}

            {Platform.OS === "ios" ? (
              <Pressable
                style={[styles.socialBtn, styles.appleBtn]}
                disabled={busy}
                onPress={onApplePress}
              >
                <Ionicons name="logo-apple" size={18} color={C.white} />
                <Text style={[styles.socialBtnText, styles.appleBtnText]}>Continue with Apple</Text>
              </Pressable>
            ) : null}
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
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: "#F5F5F5",
  },
  kicker: { fontFamily: FONT_BOLD, fontSize: 12, letterSpacing: 2, color: C.muted, textAlign: "center" },
  logo: { fontFamily: FONT_DISPLAY, fontSize: 56, color: C.black, textAlign: "center", marginTop: 4 },
  title: { fontFamily: FONT_BOLD, fontSize: 20, color: C.black, marginBottom: 8, textAlign: "center" },
  subtitle: {
    fontFamily: FONT_MEDIUM,
    fontSize: 15,
    color: C.muted,
    textAlign: "center",
    marginTop: 8,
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
  cardTitle: { fontFamily: FONT_BOLD, fontSize: 18, color: C.black, marginBottom: 16 },
  input: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 48,
    marginBottom: 12,
    fontFamily: FONT_MEDIUM,
    fontSize: 15,
    backgroundColor: "#FAFAFA",
  },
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
  switchMode: { alignItems: "center", marginTop: 14 },
  switchModeText: { fontFamily: FONT_MEDIUM, fontSize: 13, color: C.muted },
  dividerRow: { flexDirection: "row", alignItems: "center", marginVertical: 18, gap: 10 },
  divider: { flex: 1, height: 1, backgroundColor: C.border },
  dividerText: { fontFamily: FONT_BOLD, fontSize: 11, color: C.muted, letterSpacing: 1 },
  socialBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.white,
    marginBottom: 10,
  },
  socialBtnText: { fontFamily: FONT_BOLD, fontSize: 14, color: C.black },
  appleBtn: { backgroundColor: C.black, borderColor: C.black },
  appleBtnText: { color: C.white },
});
