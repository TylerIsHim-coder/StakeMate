import React from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { useAuth } from "../auth/AuthProvider";
import SignInScreen from "../screens/SignInScreen";
import OnboardingScreen from "../screens/OnboardingScreen";

export default function AuthGate({ children }) {
  const { initializing, profileLoading, profile, isSignedIn, needsOnboarding } = useAuth();

  // Only block the UI before we have a profile — not on background refreshes.
  if (initializing || (isSignedIn && profileLoading && !profile)) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color="#111111" />
      </View>
    );
  }

  if (!isSignedIn) return <SignInScreen />;
  if (needsOnboarding) return <OnboardingScreen />;
  return children;
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
  },
});
