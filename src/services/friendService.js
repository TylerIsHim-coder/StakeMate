import {
  arrayRemove,
  arrayUnion,
  doc,
  getDoc,
  onSnapshot,
  updateDoc,
} from "firebase/firestore";
import { getDb } from "../firebase/config";
import { findUserByHandle, getUserProfile } from "./userService";

export async function addFriendByHandle(currentUid, handleInput) {
  const db = getDb();
  if (!db) throw new Error("Firestore is not configured.");

  const target = await findUserByHandle(handleInput);
  if (!target) throw new Error("No user found with that handle.");
  if (target.id === currentUid) throw new Error("You can't add yourself.");

  const meRef = doc(db, "users", currentUid);
  const themRef = doc(db, "users", target.id);
  const meSnap = await getDoc(meRef);
  const friendIds = meSnap.data()?.friendIds ?? [];
  if (friendIds.includes(target.id)) throw new Error("Already friends.");

  await updateDoc(meRef, { friendIds: arrayUnion(target.id) });
  await updateDoc(themRef, { friendIds: arrayUnion(currentUid) });

  return target;
}

export async function removeFriend(currentUid, friendUid) {
  const db = getDb();
  if (!db) throw new Error("Firestore is not configured.");

  await updateDoc(doc(db, "users", currentUid), { friendIds: arrayRemove(friendUid) });
  await updateDoc(doc(db, "users", friendUid), { friendIds: arrayRemove(currentUid) });
}

export async function loadFriends(currentUid) {
  const profile = await getUserProfile(currentUid);
  const friendIds = profile?.friendIds ?? [];
  if (!friendIds.length) return [];

  const friends = await Promise.all(friendIds.map((id) => getUserProfile(id)));
  return friends.filter(Boolean).map((f) => ({
    uid: f.id ?? f.uid,
    name: f.displayName,
    handle: f.handle,
    initials: f.initials,
    record: f.record ?? "0–0",
  }));
}

export function subscribeFriends(currentUid, onChange) {
  const db = getDb();
  if (!db || !currentUid) return () => {};

  return onSnapshot(doc(db, "users", currentUid), async (snap) => {
    const friendIds = snap.data()?.friendIds ?? [];
    if (!friendIds.length) {
      onChange([]);
      return;
    }
    const friends = await Promise.all(friendIds.map((id) => getUserProfile(id)));
    onChange(
      friends.filter(Boolean).map((f) => ({
        uid: f.id ?? f.uid,
        name: f.displayName,
        handle: f.handle,
        initials: f.initials,
        record: f.record ?? "0–0",
      }))
    );
  });
}
