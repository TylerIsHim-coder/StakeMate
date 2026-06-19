import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { getDb } from "../firebase/config";

function initialsFromName(name) {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "??";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function normalizeHandle(handle) {
  const trimmed = handle.trim().toLowerCase().replace(/^@/, "");
  return trimmed.replace(/[^a-z0-9_]/g, "");
}

export function buildUserProfile(firebaseUser, profile = {}) {
  const displayName =
    profile.displayName?.trim() ||
    firebaseUser.displayName?.trim() ||
    firebaseUser.email?.split("@")[0] ||
    "Player";

  const handle = profile.handle
    ? normalizeHandle(profile.handle)
    : normalizeHandle(displayName.replace(/\s+/g, ""));

  return {
    uid: firebaseUser.uid,
    email: firebaseUser.email ?? null,
    displayName,
    handle: handle ? `@${handle}` : "@player",
    initials: initialsFromName(displayName),
    photoURL: firebaseUser.photoURL ?? profile.photoURL ?? null,
    balance: profile.balance ?? 0,
    onboarded: Boolean(profile.onboarded),
    providers: profile.providers ?? firebaseUser.providerData.map((p) => p.providerId),
    createdAt: profile.createdAt ?? null,
    updatedAt: profile.updatedAt ?? null,
  };
}

export async function getUserProfile(uid) {
  const db = getDb();
  if (!db) return null;
  const snap = await getDoc(doc(db, "users", uid));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() };
}

export async function findUserByHandle(handleInput) {
  const db = getDb();
  if (!db) return null;

  const trimmed = handleInput.trim().toLowerCase().replace(/^@/, "");
  if (!trimmed) return null;

  const handle = `@${trimmed.replace(/[^a-z0-9_]/g, "")}`;
  const snap = await getDocs(query(collection(db, "users"), where("handle", "==", handle)));
  if (snap.empty) return null;
  const docSnap = snap.docs[0];
  return { id: docSnap.id, ...docSnap.data() };
}

export async function ensureUserProfile(firebaseUser) {
  const existing = await getUserProfile(firebaseUser.uid);
  if (existing) return existing;

  const profile = buildUserProfile(firebaseUser, { onboarded: false, balance: 0 });
  const db = getDb();
  if (!db) throw new Error("Firestore is not configured.");

  await setDoc(doc(db, "users", firebaseUser.uid), {
    ...profile,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return { id: firebaseUser.uid, ...profile };
}

export async function completeOnboarding(uid, { displayName, handle }) {
  const db = getDb();
  if (!db) throw new Error("Firestore is not configured.");

  const cleanHandle = normalizeHandle(handle);
  if (!cleanHandle || cleanHandle.length < 3) {
    throw new Error("Handle must be at least 3 characters.");
  }

  const nextName = displayName.trim();
  if (!nextName) throw new Error("Display name is required.");

  const payload = {
    displayName: nextName,
    handle: `@${cleanHandle}`,
    initials: initialsFromName(nextName),
    onboarded: true,
    updatedAt: serverTimestamp(),
  };

  await updateDoc(doc(db, "users", uid), payload);
  return getUserProfile(uid);
}

export async function depositToWallet(uid, amount) {
  const db = getDb();
  if (!db) throw new Error("Firestore is not configured.");
  if (amount <= 0) throw new Error("Amount must be greater than zero.");

  await updateDoc(doc(db, "users", uid), {
    balance: increment(amount),
    updatedAt: serverTimestamp(),
  });
}

export async function updateUserBalance(uid, balance) {
  const db = getDb();
  if (!db) throw new Error("Firestore is not configured.");
  await updateDoc(doc(db, "users", uid), {
    balance,
    updatedAt: serverTimestamp(),
  });
}

export const DAILY_QUEST_KEYS = {
  FIRST_CHALLENGE: "firstChallenge",
  ADD_FUNDS: "addFunds",
  BLOCKS_SCORE: "blocksScore",
};

export function mergeDailyQuests(profile, { hasChallenges = false } = {}) {
  const stored = profile?.dailyQuests ?? {};
  return {
    firstChallenge: Boolean(stored.firstChallenge || hasChallenges),
    addFunds: Boolean(stored.addFunds),
    blocksScore: Boolean(stored.blocksScore),
  };
}

export async function completeDailyQuest(uid, questKey) {
  const db = getDb();
  if (!db) return;
  await updateDoc(doc(db, "users", uid), {
    [`dailyQuests.${questKey}`]: true,
    updatedAt: serverTimestamp(),
  });
}

export async function recordBlocksQuestScore(uid, score, previousBest = 0) {
  const db = getDb();
  if (!db) return { best: previousBest, beatHighScore: false };
  const best = Math.max(score, previousBest);
  const beatHighScore = score > previousBest && score > 0;
  const payload = {
    blocksBestScore: best,
    updatedAt: serverTimestamp(),
  };
  if (beatHighScore) payload[`dailyQuests.${DAILY_QUEST_KEYS.BLOCKS_SCORE}`] = true;
  await updateDoc(doc(db, "users", uid), payload);
  return { best, beatHighScore };
}
