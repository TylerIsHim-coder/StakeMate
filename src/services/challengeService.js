import {
  collection,
  doc,
  getDoc,
  increment,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { getDb } from "../firebase/config";

const BEST_OF_THREE = new Set(["Flappy"]);
const UNIT_BY_TYPE = {
  Steps: "steps",
  "Push-ups": "reps",
  Flappy: "pts",
  Blocks: "pts",
  "Screen time": "min",
};

function durationLabel(duration) {
  if (duration === "24 hours") return "23h 59m";
  if (duration === "12 hours") return "11h 59m";
  return duration;
}

function expiresFromDuration(duration) {
  const now = Date.now();
  if (duration === "12 hours") return new Date(now + 12 * 60 * 60 * 1000);
  if (duration === "24 hours") return new Date(now + 24 * 60 * 60 * 1000);
  if (duration === "3 days") return new Date(now + 3 * 24 * 60 * 60 * 1000);
  if (duration === "7 days") return new Date(now + 7 * 24 * 60 * 60 * 1000);
  return new Date(now + 24 * 60 * 60 * 1000);
}

function bothPlayersSubmitted(data) {
  if (data.scoresSubmitted) {
    return Boolean(data.scoresSubmitted[data.creatorId] && data.scoresSubmitted[data.opponentId]);
  }
  return (data.scores?.[data.creatorId] ?? 0) > 0 && (data.scores?.[data.opponentId] ?? 0) > 0;
}

export function mapChallengeDoc(data, viewerUid) {
  const isCreator = data.creatorId === viewerUid;
  const opponentName = isCreator ? data.opponentName : data.creatorName;
  const opponentInitials = isCreator ? data.opponentInitials : data.creatorInitials;
  const mine = data.scores?.[viewerUid] ?? 0;
  const theirs = isCreator ? (data.scores?.[data.opponentId] ?? 0) : (data.scores?.[data.creatorId] ?? 0);
  const hasSubmitted = data.scoresSubmitted
    ? Boolean(data.scoresSubmitted[viewerUid])
    : (data.scores?.[viewerUid] ?? 0) > 0;
  const leading = data.inverse ? theirs <= mine : mine >= theirs;

  let remaining = durationLabel(data.duration);
  if (BEST_OF_THREE.has(data.type)) remaining = "Best of 3";
  else if (data.status === "pending") remaining = "Awaiting accept";
  else if (data.status === "completed") remaining = "Settled";

  const anyScoreSubmitted = data.scoresSubmitted
    ? Object.values(data.scoresSubmitted).some(Boolean)
    : Object.values(data.scores ?? {}).some((s) => s > 0);
  const canLeave =
    data.status === "pending" ||
    (data.status === "active" && !anyScoreSubmitted);
  const canForfeit = data.status === "active";

  return {
    id: data.id,
    type: data.type,
    icon: data.icon,
    opponent: opponentName?.split(" ")[0] ?? "Friend",
    initials: opponentInitials ?? "??",
    opponentId: isCreator ? data.opponentId : data.creatorId,
    creatorId: data.creatorId,
    stake: data.stake,
    prize: data.prize,
    remaining,
    goal: data.goal,
    mine,
    theirs,
    unit: data.unit ?? "pts",
    trend: data.status === "completed"
      ? data.winnerId === viewerUid
        ? "You won"
        : "You lost"
      : leading
        ? "In the lead"
        : "Catching up",
    inverse: Boolean(data.inverse),
    status: data.status,
    isCreator,
    needsAccept: data.status === "pending" && !isCreator,
    hasSubmitted,
    bothSubmitted: bothPlayersSubmitted(data),
    canPlay: data.status === "active" && !hasSubmitted,
    canLeave,
    canForfeit,
    winnerId: data.winnerId ?? null,
    prizeClaimed: Boolean(data.prizeClaimed),
    createdAt: data.createdAt?.toMillis?.() ?? 0,
  };
}

export async function createChallengeInFirestore({ creator, opponent, type, stake, duration }) {
  const db = getDb();
  if (!db) throw new Error("Firestore is not configured.");
  if (stake <= 0) throw new Error("Stake must be greater than zero.");

  const creatorSnap = await getDoc(doc(db, "users", creator.uid));
  const balance = creatorSnap.data()?.balance ?? 0;
  if (balance < stake) throw new Error("Insufficient balance.");

  const ref = doc(collection(db, "challenges"));
  const expiresAt = expiresFromDuration(duration);

  await setDoc(ref, {
    id: ref.id,
    type: type.name,
    icon: type.icon,
    goal: type.detail,
    unit: UNIT_BY_TYPE[type.name] ?? "min",
    inverse: type.name === "Screen time",
    stake,
    prize: stake * 2,
    duration,
    status: "pending",
    createdAt: serverTimestamp(),
    expiresAt: Timestamp.fromDate(expiresAt),
    creatorId: creator.uid,
    creatorName: creator.displayName,
    creatorHandle: creator.handle,
    creatorInitials: creator.initials,
    opponentId: opponent.uid,
    opponentName: opponent.name,
    opponentHandle: opponent.handle,
    opponentInitials: opponent.initials,
    participantIds: [creator.uid, opponent.uid],
    scores: { [creator.uid]: 0, [opponent.uid]: 0 },
    scoresSubmitted: { [creator.uid]: false, [opponent.uid]: false },
    creatorPaid: true,
    opponentPaid: false,
    winnerId: null,
    prizeClaimed: false,
  });

  await updateDoc(doc(db, "users", creator.uid), { balance: increment(-stake) });
  return ref.id;
}

export async function acceptChallenge(challengeId, opponentUid) {
  const db = getDb();
  if (!db) throw new Error("Firestore is not configured.");

  const ref = doc(db, "challenges", challengeId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error("Challenge not found.");

  const data = snap.data();
  if (data.opponentId !== opponentUid) throw new Error("Not your challenge to accept.");
  if (data.status !== "pending") throw new Error("Challenge is no longer pending.");

  const userSnap = await getDoc(doc(db, "users", opponentUid));
  const balance = userSnap.data()?.balance ?? 0;
  if (balance < data.stake) throw new Error("Insufficient balance to accept.");

  await updateDoc(ref, { status: "active", opponentPaid: true });
  await updateDoc(doc(db, "users", opponentUid), { balance: increment(-data.stake) });
}

export async function submitChallengeScore(challengeId, uid, score) {
  const db = getDb();
  if (!db) throw new Error("Firestore is not configured.");

  const ref = doc(db, "challenges", challengeId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;

  const data = snap.data();
  if (data.status !== "active") return mapChallengeDoc(data, uid);
  if (!data.participantIds?.includes(uid)) return null;

  if (data.scoresSubmitted?.[uid]) return mapChallengeDoc(data, uid);

  const nextScore = Math.max(0, score);
  await updateDoc(ref, {
    [`scores.${uid}`]: nextScore,
    [`scoresSubmitted.${uid}`]: true,
  });
  const updated = {
    ...data,
    scores: { ...data.scores, [uid]: nextScore },
    scoresSubmitted: { ...data.scoresSubmitted, [uid]: true },
  };
  return mapChallengeDoc(updated, uid);
}

export async function settleChallenge(challengeId) {
  const db = getDb();
  if (!db) throw new Error("Firestore is not configured.");

  const ref = doc(db, "challenges", challengeId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;

  const data = snap.data();
  if (data.status === "completed") return data;

  const creatorScore = data.scores?.[data.creatorId] ?? 0;
  const opponentScore = data.scores?.[data.opponentId] ?? 0;
  let winnerId = null;

  if (data.inverse) {
    if (creatorScore < opponentScore) winnerId = data.creatorId;
    else if (opponentScore < creatorScore) winnerId = data.opponentId;
    else winnerId = data.creatorId;
  } else {
    if (creatorScore > opponentScore) winnerId = data.creatorId;
    else if (opponentScore > creatorScore) winnerId = data.opponentId;
    else winnerId = data.creatorId;
  }

  await updateDoc(ref, {
    status: "completed",
    winnerId,
    settledAt: serverTimestamp(),
  });

  return { ...data, status: "completed", winnerId };
}

export async function claimChallengePrize(challengeId, uid) {
  const db = getDb();
  if (!db) throw new Error("Firestore is not configured.");

  const ref = doc(db, "challenges", challengeId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;

  const data = snap.data();
  if (data.status !== "completed" || data.winnerId !== uid || data.prizeClaimed) return null;
  if (!data.participantIds?.includes(uid)) return null;

  await updateDoc(ref, { prizeClaimed: true });
  await updateDoc(doc(db, "users", uid), { balance: increment(data.prize) });
  return data.prize;
}

export async function leaveChallenge(challengeId, uid) {
  const db = getDb();
  if (!db) throw new Error("Firestore is not configured.");

  const ref = doc(db, "challenges", challengeId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error("Challenge not found.");

  const data = snap.data();
  if (!data.participantIds?.includes(uid)) throw new Error("Not your challenge.");
  if (data.status === "completed" || data.status === "cancelled") {
    throw new Error("Challenge is already finished.");
  }

  const anyScoreSubmitted = data.scoresSubmitted
    ? Object.values(data.scoresSubmitted).some(Boolean)
    : Object.values(data.scores ?? {}).some((s) => s > 0);
  if (data.status === "active" && anyScoreSubmitted) {
    throw new Error("Can't leave after a score has been submitted.");
  }

  await updateDoc(ref, {
    status: "cancelled",
    cancelledAt: serverTimestamp(),
    cancelledBy: uid,
  });

  if (data.creatorPaid) {
    await updateDoc(doc(db, "users", data.creatorId), { balance: increment(data.stake) });
  }
  if (data.opponentPaid) {
    await updateDoc(doc(db, "users", data.opponentId), { balance: increment(data.stake) });
  }
}

export async function forfeitChallenge(challengeId, uid) {
  const db = getDb();
  if (!db) throw new Error("Firestore is not configured.");

  const ref = doc(db, "challenges", challengeId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error("Challenge not found.");

  const data = snap.data();
  if (!data.participantIds?.includes(uid)) throw new Error("Not your challenge.");
  if (data.status !== "active") throw new Error("Only active challenges can be forfeited.");

  const winnerId = uid === data.creatorId ? data.opponentId : data.creatorId;

  await updateDoc(ref, {
    status: "completed",
    winnerId,
    forfeitedBy: uid,
    settledAt: serverTimestamp(),
  });
}

export function subscribeUserChallenges(uid, onChange) {
  const db = getDb();
  if (!db || !uid) return () => {};

  const q = query(
    collection(db, "challenges"),
    where("participantIds", "array-contains", uid)
  );

  return onSnapshot(q, (snapshot) => {
    const items = snapshot.docs
      .map((d) => mapChallengeDoc({ ...d.data(), id: d.id }, uid))
      .filter((c) => c.status !== "cancelled")
      .sort((a, b) => b.createdAt - a.createdAt);
    onChange(items);
  });
}
