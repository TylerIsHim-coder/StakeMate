import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { getFirebaseAuth, isFirebaseConfigured } from "../firebase/config";
import { signOut as authSignOut } from "../firebase/authActions";
import { ensureUserProfile, getUserProfile } from "../services/userService";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [initializing, setInitializing] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);

  useEffect(() => {
    if (!isFirebaseConfigured()) {
      setInitializing(false);
      return undefined;
    }

    const auth = getFirebaseAuth();
    if (!auth) {
      setInitializing(false);
      return undefined;
    }

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setInitializing(false);
        return;
      }

      setProfileLoading(true);
      try {
        let nextProfile = await getUserProfile(user.uid);
        if (!nextProfile) {
          nextProfile = await ensureUserProfile(user);
        }
        setProfile(nextProfile);
      } catch (error) {
        console.warn("Failed to load user profile", error);
        setProfile(null);
      } finally {
        setProfileLoading(false);
        setInitializing(false);
      }
    });

    return unsubscribe;
  }, []);

  const refreshProfile = async () => {
    if (!firebaseUser) return null;
    setProfileLoading(true);
    try {
      const nextProfile = await getUserProfile(firebaseUser.uid);
      setProfile(nextProfile);
      return nextProfile;
    } finally {
      setProfileLoading(false);
    }
  };

  const signOut = async () => {
    await authSignOut();
    setFirebaseUser(null);
    setProfile(null);
  };

  const value = useMemo(
    () => ({
      firebaseUser,
      profile,
      initializing,
      profileLoading,
      isConfigured: isFirebaseConfigured(),
      isSignedIn: Boolean(firebaseUser),
      needsOnboarding: Boolean(firebaseUser && profile && !profile.onboarded),
      refreshProfile,
      signOut,
    }),
    [firebaseUser, profile, initializing, profileLoading]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
