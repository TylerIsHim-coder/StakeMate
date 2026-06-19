import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Alert,
  Easing,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  useFonts,
} from "@expo-google-fonts/plus-jakarta-sans";
import { Anton_400Regular } from "@expo-google-fonts/anton";
import PushupSession from "./src/pushups/PushupSession";
import ScreenTimeSession from "./src/screentime/ScreenTimeSession";
import FlappySession from "./src/game/FlappySession";
import BlockSession from "./src/blocks/BlockSession";
import FriendsScreen from "./src/screens/FriendsScreen";
import { AuthProvider, useAuth } from "./src/auth/AuthProvider";
import AuthGate from "./src/auth/AuthGate";
import {
  completeDailyQuest,
  DAILY_QUEST_KEYS,
  depositToWallet,
  mergeDailyQuests,
  recordBlocksQuestScore,
} from "./src/services/userService";
import { addFriendByHandle, removeFriend, subscribeFriends } from "./src/services/friendService";
import {
  acceptChallenge,
  claimChallengePrize,
  createChallengeInFirestore,
  forfeitChallenge,
  leaveChallenge,
  settleChallenge,
  submitChallengeScore,
  subscribeUserChallenges,
} from "./src/services/challengeService";

const C = {
  white: "#FFFFFF",
  black: "#000000",
  surface: "#F5F5F5",
  border: "#E0E0E0",
  muted: "#9E9E9E",
};

// Cotton-candy gradient: light blue → lavender → baby pink.
const COTTON_CANDY = ["#C4E6F7", "#EAE7F1", "#F9D9E4"];

const BEST_OF_THREE_TYPES = new Set(["Flappy"]);
const PLAYABLE_GAME_TYPES = new Set(["Flappy", "Blocks"]);
const TAB_BAR_CLEARANCE = Platform.OS === "web" ? 96 : 108;

const challengeTypes = [
  { name: "Steps", icon: "footsteps-outline", detail: "Most steps" },
  { name: "Push-ups", icon: "barbell-outline", detail: "Most push-ups in 12 hours" },
  { name: "Flappy", icon: "game-controller-outline", detail: "Best of 3 · most points wins" },
  { name: "Blocks", icon: "grid-outline", detail: "Single board · highest score wins" },
  { name: "Screen time", icon: "phone-portrait-outline", detail: "Lowest screen time wins" },
  { name: "Reading", icon: "book-outline", detail: "Most minutes" },
];

const durations = ["12 hours", "24 hours", "3 days", "7 days"];

const UNIT_BY_TYPE = {
  Steps: "steps",
  "Push-ups": "reps",
  Flappy: "pts",
  Blocks: "pts",
  "Screen time": "min",
};

const BLOCKS_PRACTICE = {
  id: "__blocks_practice__",
  type: "Blocks",
  icon: "grid-outline",
  opponent: "Solo",
  initials: "—",
  stake: 0,
  prize: 0,
  remaining: "Practice",
  goal: "Beat your high score",
  mine: 0,
  theirs: 0,
  unit: "pts",
  trend: "Practice run",
};

const DAILY_QUESTS = [
  { key: DAILY_QUEST_KEYS.FIRST_CHALLENGE, label: "Send your first challenge" },
  { key: DAILY_QUEST_KEYS.ADD_FUNDS, label: "Add funds to your wallet" },
  { key: DAILY_QUEST_KEYS.BLOCKS_SCORE, label: "Beat a high score in Blocks" },
];

const marqueeMetrics = [
  { icon: "footsteps-outline", label: "STEPS" },
  { icon: "phone-portrait-outline", label: "SCREEN TIME" },
  { icon: "book-outline", label: "READING" },
  { icon: "barbell-outline", label: "WORKOUTS" },
  { icon: "flame-outline", label: "CALORIES" },
  { icon: "moon-outline", label: "SLEEP" },
  { icon: "school-outline", label: "STUDYING" },
];

function AppIcon({ name, size = 22, color = C.black }) {
  return <Ionicons name={name} size={size} color={color} />;
}

// Light tap feedback for button presses (no-op on web).
function tapHaptic() {
  if (Platform.OS === "web") return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

// Pressable that fires light haptic feedback on every press.
function Tappable({ onPress, ...props }) {
  return (
    <Pressable
      onPress={onPress ? (e) => { tapHaptic(); onPress(e); } : undefined}
      {...props}
    />
  );
}

// Staggered page-load reveal (fade + rise), MagicUI BlurFade-style.
function Reveal({ delay = 0, children, style }) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(progress, {
      toValue: 1,
      duration: 560,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [delay, progress]);
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [16, 0] });
  return (
    <Animated.View style={[style, { opacity: progress, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
}

// Static, swipeable row of metric pills.
function Marquee() {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.marqueeWrap}
      contentContainerStyle={styles.marqueeSet}
    >
      {marqueeMetrics.map((metric, index) => (
        <View key={`${metric.label}-${index}`} style={styles.marqueeChip}>
          <AppIcon name={metric.icon} size={13} color={C.muted} />
          <Text style={styles.marqueeChipText}>{metric.label}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

// Sparse dot-pattern texture behind the hero, MagicUI DotPattern-style.
function DotGrid({ rows = 6, cols = 9, dotColor = "rgba(255,255,255,0.08)" }) {
  return (
    <View style={styles.dotGrid} pointerEvents="none">
      {Array.from({ length: rows }).map((_, r) => (
        <View key={r} style={styles.dotRow}>
          {Array.from({ length: cols }).map((__, c) => (
            <View key={c} style={[styles.dot, { backgroundColor: dotColor }]} />
          ))}
        </View>
      ))}
    </View>
  );
}

// Primary CTA.
function ShimmerButton({ onPress, label, icon }) {
  return (
    <Tappable onPress={onPress} style={({ pressed }) => [styles.shimmerBtn, pressed && styles.primaryButtonPressed]}>
      <Text style={styles.shimmerBtnText}>{label}</Text>
      <AppIcon name={icon} color={C.black} size={18} />
    </Tappable>
  );
}

function Avatar({ initials, size = 44, dark = false }) {
  return (
    <View
      style={[
        styles.avatar,
        { width: size, height: size, borderRadius: size / 2 },
        dark && styles.avatarDark,
      ]}
    >
      <Text style={[styles.avatarText, dark && styles.avatarTextDark]}>{initials}</Text>
    </View>
  );
}

function TopBar({ title, eyebrow, right, onBack }) {
  return (
    <View style={styles.topBar}>
      <View style={styles.topBarTitleRow}>
        {onBack ? (
          <Tappable onPress={onBack} style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
            <AppIcon name="chevron-back" size={24} />
          </Tappable>
        ) : null}
        <View style={styles.topBarCopy}>
          {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
          <Text style={styles.screenTitle}>{title}</Text>
        </View>
      </View>
      {right}
    </View>
  );
}

function BalancePill({ balance, onPress }) {
  return (
    <Tappable onPress={onPress} style={({ pressed }) => [styles.balancePill, pressed && styles.pressed]}>
      <View style={styles.balanceCoin}>
        <Text style={styles.balanceCoinText}>$</Text>
      </View>
      <Text style={styles.balanceText}>${balance.toFixed(2)}</Text>
    </Tappable>
  );
}

function ProgressBar({ value, inverse = false, glass = false }) {
  const width = `${Math.max(8, Math.min(100, value))}%`;
  return (
    <View style={[styles.progressTrack, glass && styles.progressTrackGlass]}>
      <View style={[styles.progressFill, { width }, inverse && styles.progressFillSoft, glass && styles.progressFillGlass]} />
    </View>
  );
}

function ChallengeCard({ item, onPress }) {
  const leading = item.inverse ? item.theirs <= item.mine : item.mine >= item.theirs;

  return (
    <Tappable onPress={onPress} style={({ pressed }) => [styles.challengeCardWrap, pressed && styles.cardPressed]}>
      <LinearGradient
        colors={COTTON_CANDY}
        locations={[0, 0.5, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.challengeCard}
      >
        <DotGrid rows={5} cols={10} dotColor="rgba(10,12,20,0.055)" />

        <View style={styles.cardHeader}>
          <View style={styles.typePillGlass}>
            <AppIcon name={item.icon} size={15} />
            <Text style={styles.typePillText}>{item.type}</Text>
          </View>
        </View>

        <View style={styles.versusRow}>
          <View style={styles.cardTitleBlock}>
            <Text style={styles.cardKicker}>YOU VS {item.opponent.toUpperCase()}</Text>
            <Text style={styles.cardTitle} numberOfLines={2}>{item.goal}</Text>
          </View>
          <Avatar initials={item.initials} dark size={46} />
        </View>

        <View style={styles.cardScorePanel}>
          <View style={styles.cardScoreSide}>
            <Text style={[styles.cardScoreValue, leading && styles.cardScoreValueLead]}>{item.mine.toLocaleString()}</Text>
            <Text style={styles.cardScoreUnit}>You · {item.unit}</Text>
          </View>
          <View style={styles.cardScoreDivider} />
          <View style={[styles.cardScoreSide, styles.cardScoreSideRight]}>
            <Text style={[styles.cardScoreValueOpp, !leading && styles.cardScoreValueLead]}>{item.theirs.toLocaleString()}</Text>
            <Text style={styles.cardScoreUnit}>{item.opponent}</Text>
          </View>
        </View>

        <View style={styles.cardFooter}>
          <View style={styles.stakePill}>
            <Text style={styles.stakePillText}>${item.prize} pot</Text>
          </View>
        </View>
      </LinearGradient>
    </Tappable>
  );
}

function DailyQuestCard({ dailyQuests, onCreate, onWallet, onPlayBlocks }) {
  const completedCount = DAILY_QUESTS.filter((q) => dailyQuests[q.key]).length;
  const progressPct = `${Math.max(8, (completedCount / DAILY_QUESTS.length) * 100)}%`;
  const allDone = completedCount === DAILY_QUESTS.length;

  const questActions = {
    [DAILY_QUEST_KEYS.FIRST_CHALLENGE]: onCreate,
    [DAILY_QUEST_KEYS.ADD_FUNDS]: onWallet,
    [DAILY_QUEST_KEYS.BLOCKS_SCORE]: onPlayBlocks,
  };

  return (
    <View style={styles.questCard}>
      <View style={styles.questHeader}>
        <Text style={styles.questTitle}>Daily Quest</Text>
        <Text style={styles.questProgress}>
          {completedCount}/{DAILY_QUESTS.length} complete
        </Text>
      </View>
      <View style={styles.questTrack}>
        <View style={[styles.questFill, { width: progressPct }]} />
      </View>
      {DAILY_QUESTS.map((quest) => {
        const done = Boolean(dailyQuests[quest.key]);
        return (
          <Tappable
            key={quest.key}
            onPress={done ? undefined : questActions[quest.key]}
            style={({ pressed }) => [
              styles.questRow,
              done && styles.questRowDone,
              pressed && !done && styles.pressed,
            ]}
          >
            <View style={[styles.questCheck, done && styles.questCheckDone]}>
              {done ? <AppIcon name="checkmark" size={13} color={C.white} /> : null}
            </View>
            <Text style={[styles.questLabel, done && styles.questLabelDone]}>{quest.label}</Text>
            {!done ? <AppIcon name="chevron-forward" size={18} color={C.muted} /> : null}
          </Tappable>
        );
      })}
      <Tappable
        onPress={allDone ? undefined : onCreate}
        style={({ pressed }) => [
          styles.questRow,
          allDone && styles.questRowReward,
          pressed && !allDone && styles.pressed,
        ]}
      >
        <View style={[styles.questReward, allDone && styles.questRewardDone]}>
          <AppIcon name="gift" size={15} color={C.white} />
        </View>
        <Text style={[styles.questLabel, allDone && styles.questLabelLight]}>
          {allDone ? "All quests complete!" : "Complete all to unlock rewards"}
        </Text>
        {!allDone ? <AppIcon name="chevron-forward" size={18} color={C.muted} /> : null}
      </Tappable>
    </View>
  );
}

// Live head-to-head hero — the headline of the home screen.
// Promotes the active matchup (VS, live scores, countdown) above everything else.
function HeroMatchup({ item, userInitials, onPress }) {
  const initials = userInitials || "ME";
  const leading = item.inverse ? item.theirs <= item.mine : item.mine >= item.theirs;
  const tied = item.mine === item.theirs;
  const ctaLabel =
    item.canPlay && item.type === "Screen time"
      ? "Start blocking"
      : item.canPlay && item.type === "Push-ups"
        ? "Start session"
        : item.canPlay && PLAYABLE_GAME_TYPES.has(item.type)
          ? "Take your shot"
          : "View challenge";

  return (
    <Tappable onPress={onPress} style={({ pressed }) => [styles.heroWrap, pressed && styles.cardPressed]}>
      <LinearGradient
        colors={COTTON_CANDY}
        locations={[0, 0.5, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.hero}
      >
        <DotGrid rows={6} cols={11} dotColor="rgba(10,12,20,0.05)" />

        <View style={styles.heroTopRow}>
          <View style={styles.typePillGlass}>
            <AppIcon name={item.icon} size={15} />
            <Text style={styles.typePillText}>{item.type}</Text>
          </View>
        </View>

        <Text style={styles.heroGoal} numberOfLines={2}>{item.goal}</Text>

        <View style={styles.heroVsRow}>
          <View style={styles.heroPlayer}>
            <Avatar initials={initials} dark size={58} />
            <Text style={styles.heroPlayerName}>You</Text>
            <Text style={[styles.heroScore, leading && !tied && styles.heroScoreLead]}>
              {item.mine.toLocaleString()}
            </Text>
          </View>

          <Text style={styles.heroVs}>VS</Text>

          <View style={styles.heroPlayer}>
            <Avatar initials={item.initials} size={58} />
            <Text style={styles.heroPlayerName} numberOfLines={1}>{item.opponent}</Text>
            <Text style={[styles.heroScore, !leading && !tied && styles.heroScoreLead]}>
              {item.theirs.toLocaleString()}
            </Text>
          </View>
        </View>

        <View style={styles.heroFooter}>
          <View style={styles.stakePill}>
            <Text style={styles.stakePillText}>${item.prize} pot</Text>
          </View>
        </View>

        <View style={styles.heroCta}>
          <Text style={styles.heroCtaText}>{ctaLabel}</Text>
          <AppIcon name="arrow-forward" size={18} color={C.white} />
        </View>
      </LinearGradient>
    </Tappable>
  );
}

function HomeScreen({ balance, challenges, userInitials, dailyQuests, onWallet, onChallenge, onCreate, onPlayBlocks }) {
  const initials = userInitials || "??";
  const [hero, ...rest] = challenges;
  return (
    <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
      <Reveal delay={0}>
        <TopBar
          eyebrow="NOTCH · SATURDAY"
          title="Make it count."
          right={<BalancePill balance={balance} onPress={onWallet} />}
        />
      </Reveal>

      {challenges.length ? (
        <>
          <Reveal delay={70} style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Live now</Text>
            <View style={styles.liveTag}>
              <View style={styles.liveDot} />
              <Text style={styles.liveTagText}>{challenges.length} LIVE</Text>
            </View>
          </Reveal>

          <Reveal delay={140}>
            <HeroMatchup item={hero} userInitials={userInitials} onPress={() => onChallenge(hero)} />
          </Reveal>

          <Reveal delay={210}>
            <View style={styles.statStrip}>
              <View style={styles.statStripItem}>
                <Text style={styles.statStripValue}>$0</Text>
                <Text style={styles.statStripLabel}>Total won</Text>
              </View>
              <View style={styles.statStripDivider} />
              <View style={styles.statStripItem}>
                <Text style={styles.statStripValue}>0–0</Text>
                <Text style={styles.statStripLabel}>Record</Text>
              </View>
              <View style={styles.statStripDivider} />
              <View style={styles.statStripItem}>
                <Text style={styles.statStripValue}>{challenges.length}</Text>
                <Text style={styles.statStripLabel}>Active</Text>
              </View>
            </View>
          </Reveal>

          {rest.length ? (
            <>
              <Reveal delay={260} style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>More matchups</Text>
                <Text style={styles.sectionMeta}>{rest.length} MORE</Text>
              </Reveal>

              {rest.map((item, index) => (
                <Reveal key={item.id} delay={310 + index * 60}>
                  <ChallengeCard item={item} onPress={() => onChallenge(item)} />
                </Reveal>
              ))}
            </>
          ) : null}
        </>
      ) : (
        <>
        <Reveal delay={70}>
          <Marquee />
        </Reveal>
        <Reveal delay={140}>
          <LinearGradient
            colors={COTTON_CANDY}
            locations={[0, 0.5, 1]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.emptyCard}
          >
            <DotGrid />
            <View style={styles.versusRowEmpty}>
              <View style={styles.versusAvatar}>
                <Text style={styles.versusAvatarText}>{initials}</Text>
              </View>
              <Text style={styles.versusVs}>VS</Text>
              <View style={[styles.versusAvatar, styles.versusAvatarOpponent]}>
                <AppIcon name="person" size={22} color={C.white} />
              </View>
            </View>
            <Text style={styles.emptyOverline}>YOUR FIRST MOVE</Text>
            <Text style={styles.emptyTitle}>Turn a habit into a head-to-head.</Text>
            <Text style={styles.emptyCopy}>Choose the metric. Set the stakes. Prove it in real life.</Text>
            <ShimmerButton onPress={onCreate} label="Start a challenge" icon="arrow-forward" />
          </LinearGradient>
        </Reveal>
        </>
      )}

      <Reveal delay={challenges.length ? 280 : 210}>
        <DailyQuestCard
          dailyQuests={dailyQuests}
          onCreate={onCreate}
          onWallet={onWallet}
          onPlayBlocks={onPlayBlocks}
        />
      </Reveal>
    </ScrollView>
  );
}

function SettlementPopup({ visible, popupId, won, amount, opponent, onDismiss }) {
  const cardScale = useRef(new Animated.Value(0.88)).current;
  const backdrop = useRef(new Animated.Value(0)).current;
  const cardOpacity = useRef(new Animated.Value(0)).current;
  const countAnim = useRef(new Animated.Value(0)).current;
  const animatedIdRef = useRef(null);
  const dismissReadyRef = useRef(false);
  const [displayAmount, setDisplayAmount] = useState(0);

  useEffect(() => {
    if (!visible || !popupId) {
      animatedIdRef.current = null;
      dismissReadyRef.current = false;
      return undefined;
    }

    if (animatedIdRef.current === popupId) return undefined;
    animatedIdRef.current = popupId;
    dismissReadyRef.current = false;

    countAnim.setValue(0);
    cardScale.setValue(0.88);
    backdrop.setValue(0);
    cardOpacity.setValue(0);
    setDisplayAmount(0);

    Animated.parallel([
      Animated.timing(backdrop, { toValue: 1, duration: 260, useNativeDriver: true }),
      Animated.timing(cardOpacity, { toValue: 1, duration: 260, useNativeDriver: true }),
      Animated.spring(cardScale, { toValue: 1, friction: 7, tension: 90, useNativeDriver: true }),
      Animated.timing(countAnim, {
        toValue: amount,
        duration: 1500,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
    ]).start();

    const listener = countAnim.addListener(({ value }) => setDisplayAmount(Math.round(value)));
    Haptics.notificationAsync(
      won ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning
    );

    const dismissTimer = setTimeout(() => {
      dismissReadyRef.current = true;
    }, 500);

    return () => {
      countAnim.removeListener(listener);
      clearTimeout(dismissTimer);
    };
  }, [visible, popupId, amount, won, backdrop, cardOpacity, cardScale, countAnim]);

  const handleDismiss = () => {
    if (!dismissReadyRef.current) return;
    onDismiss();
  };

  if (!visible) return null;

  return (
    <Modal visible transparent animationType="none" onRequestClose={handleDismiss}>
      <View style={styles.settlementOverlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={handleDismiss}>
          <Animated.View style={[styles.settlementBackdrop, { opacity: backdrop }]} />
        </Pressable>
        <Animated.View
          style={[styles.settlementCard, { transform: [{ scale: cardScale }], opacity: cardOpacity }]}
        >
        <View style={[styles.settlementBadge, won ? styles.settlementBadgeWin : styles.settlementBadgeLoss]}>
          <AppIcon name={won ? "trophy" : "close-circle"} size={28} color={won ? C.black : "#D64545"} />
        </View>
        <Text style={styles.settlementEyebrow}>{won ? "VICTORY" : "DEFEAT"}</Text>
        <Text style={styles.settlementTitle}>{won ? "You won the pot!" : "You lost this one"}</Text>
        <Text style={[styles.settlementAmount, won ? styles.settlementAmountWin : styles.settlementAmountLoss]}>
          {won ? "+" : "-"}${displayAmount}
        </Text>
        <Text style={styles.settlementCopy}>
          {won
            ? `${opponent} paid their stake — the full $${amount} pot is yours.`
            : `Your $${amount} stake goes to ${opponent}.`}
        </Text>
        <Text style={styles.settlementHint}>Tap outside to close</Text>
      </Animated.View>
    </View>
    </Modal>
  );
}

function DetailScoreboard({ item, userInitials }) {
  const leading = item.inverse ? item.theirs <= item.mine : item.mine >= item.theirs;
  const tied = item.mine === item.theirs;

  return (
    <LinearGradient
      colors={COTTON_CANDY}
      locations={[0, 0.5, 1]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.detailScoreboard}
    >
      <DotGrid rows={4} cols={9} dotColor="rgba(10,12,20,0.05)" />
      <View style={styles.detailScoreRow}>
        <View style={styles.detailScoreCol}>
          <Avatar initials={userInitials || "??"} dark size={52} />
          <Text style={styles.detailScoreName}>You</Text>
          <Text style={[styles.detailScoreValue, leading && !tied && styles.detailScoreValueLead, !leading && !tied && styles.detailScoreValueTrail]}>
            {item.mine.toLocaleString()}
          </Text>
          <Text style={styles.detailScoreUnit}>{item.unit}</Text>
        </View>

        <View style={styles.detailScoreCenter}>
          <Text style={styles.detailScoreVs}>VS</Text>
          <Text style={styles.detailScoreStatus}>
            {tied ? "Tied" : leading ? "Leading" : "Trailing"}
          </Text>
        </View>

        <View style={[styles.detailScoreCol, styles.detailScoreColRight]}>
          <Avatar initials={item.initials} size={52} />
          <Text style={styles.detailScoreName}>{item.opponent}</Text>
          <Text style={[styles.detailScoreValue, !leading && !tied && styles.detailScoreValueLead, leading && !tied && styles.detailScoreValueTrail]}>
            {item.theirs.toLocaleString()}
          </Text>
          <Text style={styles.detailScoreUnit}>{item.unit}</Text>
        </View>
      </View>
    </LinearGradient>
  );
}

function DetailScreen({ item, onRecord, onBlock, onPlay, onAccept, onLeave, onForfeit, userInitials }) {
  const canPlay = item.canPlay && PLAYABLE_GAME_TYPES.has(item.type);
  const canRecord = item.canPlay && item.type === "Push-ups";
  const canBlock = item.canPlay && item.type === "Screen time";
  const leaveLabel = item.status === "pending"
    ? item.isCreator
      ? "Cancel challenge"
      : "Decline challenge"
    : "Leave challenge";
  const eyebrow = item.status === "pending" ? "INCOMING CHALLENGE" : "LIVE CHALLENGE";

  return (
    <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
      <TopBar
        title={item.type}
        eyebrow={eyebrow}
        right={
          <LinearGradient
            colors={COTTON_CANDY}
            locations={[0, 0.5, 1]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.detailPotBadge}
          >
            <Text style={styles.detailPotAmount}>${item.prize}</Text>
            <Text style={styles.detailPotLabel}>TOTAL POT</Text>
          </LinearGradient>
        }
      />

      <View style={styles.detailIntro}>
        <Text style={styles.detailGoal}>{item.goal}</Text>
        <Text style={styles.detailMeta}>
          ${item.stake} stake each · winner takes the pot
        </Text>
      </View>

      <DetailScoreboard item={item} userInitials={userInitials} />

      <View style={styles.detailActions}>
        {item.needsAccept ? (
          <Tappable
            onPress={onAccept}
            style={({ pressed }) => [styles.recordButton, pressed && styles.pressed]}
          >
            <AppIcon name="checkmark-circle" size={19} color={C.white} />
            <Text style={styles.recordButtonText}>Accept · ${item.stake} stake</Text>
          </Tappable>
        ) : null}
        {item.status === "pending" && item.isCreator ? (
          <View style={styles.pendingBanner}>
            <Text style={styles.pendingBannerText}>Waiting for {item.opponent} to accept</Text>
          </View>
        ) : null}
        {canRecord ? (
          <Tappable
            onPress={onRecord}
            style={({ pressed }) => [styles.recordButton, pressed && styles.pressed]}
          >
            <AppIcon name="videocam" size={19} color={C.white} />
            <Text style={styles.recordButtonText}>Start push-up session</Text>
          </Tappable>
        ) : null}
        {canBlock ? (
          <Tappable
            onPress={onBlock}
            style={({ pressed }) => [styles.recordButton, pressed && styles.pressed]}
          >
            <AppIcon name="shield-checkmark" size={19} color={C.white} />
            <Text style={styles.recordButtonText}>Start screen time block</Text>
          </Tappable>
        ) : null}
        {canPlay ? (
          <Tappable
            onPress={onPlay}
            style={({ pressed }) => [styles.recordButton, pressed && styles.pressed]}
          >
            <AppIcon name={item.type === "Blocks" ? "grid" : "game-controller"} size={19} color={C.white} />
            <Text style={styles.recordButtonText}>
              {item.type === "Blocks" ? "Play your board" : "Play your 3 runs"}
            </Text>
          </Tappable>
        ) : null}
        {item.status === "active" && item.hasSubmitted ? (
          <View style={styles.pendingBanner}>
            <Text style={styles.pendingBannerText}>
              Score submitted · waiting for {item.opponent} to finish
            </Text>
          </View>
        ) : null}
        {item.status === "completed" ? (
          <View style={styles.settledBanner}>
            <Text style={styles.settledBannerText}>
              {item.winnerId && item.trend === "You won" ? "Challenge settled — you won!" : "Challenge settled"}
            </Text>
          </View>
        ) : null}
        {item.canLeave ? (
          <Tappable
            onPress={onLeave}
            style={({ pressed }) => [styles.leaveButton, pressed && styles.pressed]}
          >
            <AppIcon name="exit-outline" size={19} color="#D64545" />
            <Text style={styles.leaveButtonText}>{leaveLabel}</Text>
          </Tappable>
        ) : null}
        {item.canForfeit ? (
          <Tappable
            onPress={onForfeit}
            style={({ pressed }) => [styles.forfeitButton, pressed && styles.pressed]}
          >
            <AppIcon name="flag-outline" size={19} color="#D64545" />
            <Text style={styles.forfeitButtonText}>Forfeit challenge</Text>
          </Tappable>
        ) : null}
      </View>
    </ScrollView>
  );
}

function OptionRow({ selected, onPress, icon, title, subtitle, trailing }) {
  return (
    <Tappable onPress={onPress} style={({ pressed }) => [styles.optionRow, selected && styles.optionSelected, pressed && styles.pressed]}>
      <View style={styles.optionLeft}>
        {icon ? <View style={styles.optionIcon}><AppIcon name={icon} size={20} /></View> : null}
        <View>
          <Text style={styles.optionTitle}>{title}</Text>
          {subtitle ? <Text style={styles.optionSubtitle}>{subtitle}</Text> : null}
        </View>
      </View>
      {trailing || (
        <View style={[styles.radio, selected && styles.radioSelected]}>
          {selected ? <View style={styles.radioDot} /> : null}
        </View>
      )}
    </Tappable>
  );
}

// Vibrant per-challenge artwork for the arcade-style picker.
const typeVisuals = {
  Flappy: { colors: ["#43C6AC", "#1A8FE3"], icon: "game-controller" },
  Blocks: { colors: ["#1B2A6B", "#0A1240"], icon: "grid" },
  Steps: { colors: ["#FF9966", "#FF5E62"], icon: "footsteps" },
  "Push-ups": { colors: ["#7F53AC", "#647DEE"], icon: "barbell" },
  "Screen time": { colors: ["#00B4DB", "#0083B0"], icon: "phone-portrait" },
  Reading: { colors: ["#F857A6", "#A95EFF"], icon: "book" },
  default: { colors: ["#3A3A3A", "#1A1A1A"], icon: "flash" },
};

function GameTile({ item, selected, onPress, featured }) {
  const v = typeVisuals[item.name] || typeVisuals.default;
  return (
    <Tappable
      onPress={onPress}
      style={({ pressed }) => [styles.gameTileWide, selected && styles.gameTileSelected, pressed && styles.cardPressed]}
    >
      {v.image ? (
        <Image source={v.image} style={StyleSheet.absoluteFill} resizeMode="cover" />
      ) : (
        <LinearGradient colors={v.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      )}
      <LinearGradient
        colors={["rgba(0,0,0,0)", "rgba(0,0,0,0.2)", "rgba(0,0,0,0.65)"]}
        locations={[0, 0.5, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <View style={styles.gameTileFill}>
        <View style={styles.gameTileTopRow}>
          {featured ? (
            <View style={styles.tileRibbon}>
              <Text style={styles.tileRibbonText}>FEATURED</Text>
            </View>
          ) : (
            <View />
          )}
          {selected ? (
            <View style={styles.tileCheck}>
              <AppIcon name="checkmark" size={15} color={C.black} />
            </View>
          ) : (
            <View />
          )}
        </View>
        <View style={styles.gameTileBottom}>
          <View style={styles.gameTileBottomText}>
            <Text style={[styles.tileTitle, styles.tileTitleFeatured]}>{item.name}</Text>
            <Text style={styles.tileDetail}>{item.detail}</Text>
          </View>
        </View>
      </View>
    </Tappable>
  );
}

function CreateScreen({ onClose, onCreated, friends, onNeedFriends }) {
  const [step, setStep] = useState(1);
  const [opponent, setOpponent] = useState(null);
  const [search, setSearch] = useState("");
  const [type, setType] = useState(challengeTypes[0]);
  const [stake, setStake] = useState("20");
  const [duration, setDuration] = useState(durations[1]);
  const stakeValue = stake.length ? Number(stake) : 0;
  const gameTypes = challengeTypes.filter((t) => PLAYABLE_GAME_TYPES.has(t.name));
  const gridTypes = challengeTypes.filter((t) => !PLAYABLE_GAME_TYPES.has(t.name));
  const filteredFriends = friends.filter((person) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return person.name.toLowerCase().includes(q) || person.handle.toLowerCase().includes(q.replace("@", ""));
  });

  const tapStakeNumber = (number) => {
    if (stake.length < 4) setStake(stake === "0" ? String(number) : `${stake}${number}`);
  };

  const removeStakeNumber = () => setStake(stake.slice(0, -1));

  const next = () => {
    if (step === 1 && !opponent) return;
    if (step < 3) setStep(step + 1);
    else onCreated({ opponent, type, stake: stakeValue, duration });
  };

  const canContinue = step === 1 ? Boolean(opponent) : step === 3 ? stakeValue > 0 : true;

  return (
    <View style={styles.modalScreen}>
      <View style={styles.modalHeader}>
        {step > 1 ? (
          <Tappable onPress={() => setStep(step - 1)} style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
            <AppIcon name="chevron-back" />
          </Tappable>
        ) : (
          <View style={styles.iconButtonGhost} />
        )}
        <Text style={styles.modalTitle}>New challenge</Text>
        <Text style={styles.stepCount}>{step}/3</Text>
      </View>
      <View style={styles.stepRail}>
        {[1, 2, 3].map((number) => <View key={number} style={[styles.stepSegment, number <= step && styles.stepSegmentActive]} />)}
      </View>
      <ScrollView contentContainerStyle={styles.modalContent} showsVerticalScrollIndicator={false}>
        {step === 1 ? (
          <>
            <Text style={styles.formTitle}>Who are you taking on?</Text>
            <Text style={styles.formSubtitle}>Pick a friend — they'll see the challenge on their device.</Text>
            <TextInput
              placeholder="Search friends"
              placeholderTextColor={C.muted}
              value={search}
              onChangeText={setSearch}
              style={styles.searchInput}
            />
            {friends.length === 0 ? (
              <View style={styles.friendsEmpty}>
                <Text style={styles.friendsEmptyTitle}>No friends yet</Text>
                <Text style={styles.friendsEmptyCopy}>Add friends by handle first, then come back to challenge them.</Text>
                <Tappable onPress={onNeedFriends} style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}>
                  <Text style={styles.secondaryButtonText}>Go to Friends</Text>
                </Tappable>
              </View>
            ) : (
              <View style={styles.optionStack}>
                {filteredFriends.map((person) => (
                  <OptionRow
                    key={person.uid}
                    selected={opponent?.uid === person.uid}
                    onPress={() => setOpponent(person)}
                    title={person.name}
                    subtitle={`${person.handle}  ·  ${person.record}`}
                    trailing={<Avatar initials={person.initials} size={42} dark={opponent?.uid === person.uid} />}
                  />
                ))}
              </View>
            )}
          </>
        ) : null}
        {step === 2 ? (
          <>
            <Text style={styles.formTitle}>Pick your challenge</Text>
            <Text style={styles.formSubtitle}>Choose your arena. Health data updates automatically.</Text>
            {[...gameTypes, ...gridTypes].map((item) => (
              <GameTile
                key={item.name}
                item={item}
                featured={PLAYABLE_GAME_TYPES.has(item.name)}
                selected={type.name === item.name}
                onPress={() => setType(item)}
              />
            ))}
          </>
        ) : null}
        {step === 3 ? (
          <View style={styles.termsScreen}>
            <Text style={styles.termsEyebrow}>YOUR STAKE</Text>
            <View style={styles.termsAmountArea}>
              <Text style={styles.termsCurrency}>$</Text>
              <Text style={styles.termsAmount}>{stakeValue}</Text>
            </View>
            <Text style={styles.termsHelper}>{opponent?.name?.split(" ")[0] ?? "Your friend"} matches this amount</Text>
            <View style={styles.termsQuickAmounts}>
              {[5, 10, 20, 50].map((amount) => (
                <Tappable
                  key={amount}
                  onPress={() => setStake(String(amount))}
                  style={({ pressed }) => [styles.quickAmount, stakeValue === amount && styles.quickAmountActive, pressed && styles.pressed]}
                >
                  <Text style={[styles.quickAmountText, stakeValue === amount && styles.textWhite]}>${amount}</Text>
                </Tappable>
              ))}
            </View>
            <View style={styles.termsNumpad}>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((number) => (
                <Tappable key={number} onPress={() => tapStakeNumber(number)} style={({ pressed }) => [styles.termsNumKey, pressed && styles.numKeyPressed]}>
                  <Text style={styles.termsNumKeyText}>{number}</Text>
                </Tappable>
              ))}
              <View style={styles.termsNumKey} />
              <Tappable onPress={() => tapStakeNumber(0)} style={({ pressed }) => [styles.termsNumKey, pressed && styles.numKeyPressed]}>
                <Text style={styles.termsNumKeyText}>0</Text>
              </Tappable>
              <Tappable onPress={removeStakeNumber} style={({ pressed }) => [styles.termsNumKey, pressed && styles.numKeyPressed]}>
                <AppIcon name="backspace-outline" size={25} />
              </Tappable>
            </View>
            <View style={styles.durationHeader}>
              <Text style={styles.fieldLabel}>{BEST_OF_THREE_TYPES.has(type.name) ? "FORMAT" : "DURATION"}</Text>
              <Text style={styles.winnerTakeText}>Winner takes ${stakeValue * 2}</Text>
            </View>
            {BEST_OF_THREE_TYPES.has(type.name) ? (
              <View style={styles.formatCard}>
                <Text style={styles.formatTitle}>Best of 3</Text>
                <Text style={styles.formatDetail}>
                  Each player gets 3 runs. Most total points across all 3 attempts wins the pot.
                </Text>
              </View>
            ) : (
              <View style={styles.durationPills}>
                {durations.map((item) => (
                  <Tappable
                    key={item}
                    onPress={() => setDuration(item)}
                    style={({ pressed }) => [styles.durationPill, duration === item && styles.durationPillActive, pressed && styles.pressed]}
                  >
                    <Text style={[styles.durationPillText, duration === item && styles.textWhite]}>{item}</Text>
                  </Tappable>
                ))}
              </View>
            )}
          </View>
        ) : null}
      </ScrollView>
      <View style={styles.fixedFooter}>
        <Tappable
          disabled={!canContinue}
          onPress={next}
          style={({ pressed }) => [
            styles.primaryButton,
            !canContinue && styles.buttonDisabled,
            pressed && canContinue && styles.primaryButtonPressed,
          ]}
        >
          <Text style={styles.primaryButtonText}>{step === 3 ? "Send challenge" : "Continue"}</Text>
          <AppIcon name={step === 3 ? "arrow-up-outline" : "arrow-forward"} color={C.white} size={20} />
        </Tappable>
      </View>
    </View>
  );
}

function WalletScreen({ balance, onAdd }) {
  const [amount, setAmount] = useState("");
  const isEmpty = amount.length === 0;
  const display = isEmpty ? 0 : Number(amount);
  const canConfirm = display > 0;

  const tapNumber = (number) => {
    if (amount.length >= 4) return;
    if (isEmpty && number === 0) return;
    setAmount(isEmpty ? String(number) : `${amount}${number}`);
  };

  const removeNumber = () => setAmount(amount.slice(0, -1));

  const confirmAdd = () => {
    if (!canConfirm) return;
    Alert.alert(
      "Add to wallet?",
      `Confirm adding $${display} to your budget.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Confirm",
          onPress: () => {
            onAdd(display);
            setAmount("");
          },
        },
      ]
    );
  };

  return (
    <View style={styles.walletScreen}>
      <View style={styles.walletHeader}>
        <View style={styles.walletHeaderSide} />
        <Text style={styles.walletHeaderTitle}>Wallet</Text>
        <View style={[styles.walletHeaderSide, styles.walletHeaderSideRight]}>
          <View style={styles.walletBalancePill}>
            <View style={styles.balanceCoin}><Text style={styles.balanceCoinText}>$</Text></View>
            <Text style={styles.walletBalanceText}>${balance.toFixed(2)}</Text>
          </View>
        </View>
      </View>
      <View style={styles.walletBody}>
        <View style={styles.walletAmountArea}>
          <View style={styles.walletAmountRow}>
            <Text style={[styles.walletCurrency, isEmpty && styles.walletAmountPlaceholder]}>$</Text>
            <Text
              style={[styles.walletAmount, isEmpty && styles.walletAmountPlaceholder]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.5}
            >
              {isEmpty ? "0" : amount}
            </Text>
          </View>
        </View>
        <View style={styles.walletNumpadWrap}>
          <View style={styles.numpad}>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((number) => (
              <Tappable key={number} onPress={() => tapNumber(number)} style={({ pressed }) => [styles.numKey, pressed && styles.numKeyPressed]}>
                <Text style={styles.numKeyText}>{number}</Text>
              </Tappable>
            ))}
            <View style={styles.numKey} />
            <Tappable onPress={() => tapNumber(0)} style={({ pressed }) => [styles.numKey, pressed && styles.numKeyPressed]}>
              <Text style={styles.numKeyText}>0</Text>
            </Tappable>
            <Tappable onPress={removeNumber} style={({ pressed }) => [styles.numKey, pressed && styles.numKeyPressed]}>
              <AppIcon name="backspace-outline" size={28} />
            </Tappable>
          </View>
        </View>
      </View>
      <View style={styles.walletFooter}>
        <Tappable
          disabled={!canConfirm}
          onPress={confirmAdd}
          style={({ pressed }) => [styles.appleButton, !canConfirm && styles.buttonDisabled, pressed && styles.primaryButtonPressed]}
        >
          <AppIcon name="logo-apple" color={C.white} size={23} />
          <Text style={styles.primaryButtonText}>Pay with Apple Pay</Text>
        </Tappable>
      </View>
    </View>
  );
}

function BottomTabs({ active, onChange, onCreate }) {
  const tabs = [
    { key: "home", icon: "home-outline", activeIcon: "home", label: "Home" },
    { key: "wallet", icon: "wallet-outline", activeIcon: "wallet", label: "Wallet" },
    { key: "friends", icon: "people-outline", activeIcon: "people", label: "Friends" },
  ];
  return (
    <View style={styles.tabBar}>
      {tabs.map((tab) => (
        <TabButton key={tab.key} tab={tab} active={active === tab.key} onPress={() => onChange(tab.key)} />
      ))}
      <Tappable onPress={onCreate} style={({ pressed }) => [styles.createTab, pressed && styles.pressed]}>
        <AppIcon name="add" color={C.white} size={27} />
      </Tappable>
    </View>
  );
}

function TabButton({ tab, active, onPress }) {
  return (
    <Tappable onPress={onPress} style={({ pressed }) => [styles.tabButton, pressed && styles.pressed]}>
      <AppIcon name={active ? tab.activeIcon : tab.icon} size={21} color={active ? C.black : C.muted} />
      <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{tab.label}</Text>
    </Tappable>
  );
}

export default function App() {
  const [fontsLoaded] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
    Anton_400Regular,
  });

  if (!fontsLoaded) return <View style={styles.loading} />;

  return (
    <AuthProvider>
      <AuthGate>
        <AppShell />
      </AuthGate>
    </AuthProvider>
  );
}

function AppShell() {
  const { profile, signOut, refreshProfile } = useAuth();
  const { width } = useWindowDimensions();
  const [screen, setScreen] = useState("home");
  const [selectedChallenge, setSelectedChallenge] = useState(null);
  const [balance, setBalance] = useState(profile?.balance ?? 0);
  const [challenges, setChallenges] = useState([]);
  const [friends, setFriends] = useState([]);
  const [friendsLoading, setFriendsLoading] = useState(true);
  const [toast, setToast] = useState("");
  const [recordingChallenge, setRecordingChallenge] = useState(null);
  const [blockingChallenge, setBlockingChallenge] = useState(null);
  const [playingChallenge, setPlayingChallenge] = useState(null);
  const [settlementPopup, setSettlementPopup] = useState(null);
  const autoSettlingRef = useRef(new Set());
  const shownSettlementsRef = useRef(new Set());
  const challengeStatusRef = useRef(new Map());

  const userId = profile?.id ?? profile?.uid;
  const dailyQuests = useMemo(
    () => mergeDailyQuests(profile, { hasChallenges: challenges.length > 0 }),
    [profile, challenges.length]
  );
  const liveChallenges = useMemo(
    () => challenges.filter((c) => c.status === "active" || c.status === "pending"),
    [challenges]
  );

  useEffect(() => {
    if (profile?.balance != null) setBalance(profile.balance);
  }, [profile?.balance]);

  useEffect(() => {
    if (!userId) return undefined;
    setFriendsLoading(true);
    const unsubFriends = subscribeFriends(userId, (list) => {
      setFriends(list);
      setFriendsLoading(false);
    });
    const unsubChallenges = subscribeUserChallenges(userId, setChallenges);
    return () => {
      unsubFriends();
      unsubChallenges();
    };
  }, [userId]);

  useEffect(() => {
    if (!userId || challenges.length === 0 || dailyQuests.firstChallenge) return;
    completeDailyQuest(userId, DAILY_QUEST_KEYS.FIRST_CHALLENGE)
      .then(() => refreshProfile())
      .catch(() => {});
  }, [userId, challenges.length, dailyQuests.firstChallenge, refreshProfile]);

  useEffect(() => {
    if (!selectedChallenge?.id) return;
    const fresh = challenges.find((c) => c.id === selectedChallenge.id);
    if (fresh) setSelectedChallenge(fresh);
  }, [challenges, selectedChallenge?.id]);

  useEffect(() => {
    if (!userId) return;
    challenges.forEach((challenge) => {
      if (challenge.status !== "completed" || challenge.winnerId !== userId || challenge.prizeClaimed) return;
      claimChallengePrize(challenge.id, userId)
        .then((prize) => {
          if (prize) refreshProfile();
        })
        .catch(() => {});
    });
  }, [challenges, userId, refreshProfile]);

  useEffect(() => {
    if (!userId) return;
    challenges.forEach((challenge) => {
      if (challenge.status !== "active") return;
      if (!challenge.bothSubmitted) return;
      if (autoSettlingRef.current.has(challenge.id)) return;

      autoSettlingRef.current.add(challenge.id);
      settleChallenge(challenge.id)
        .then((result) => {
          if (result?.winnerId === userId) {
            return claimChallengePrize(challenge.id, userId);
          }
          return null;
        })
        .catch(() => autoSettlingRef.current.delete(challenge.id));
    });
  }, [challenges, userId, refreshProfile]);

  useEffect(() => {
    if (!userId) return;
    challenges.forEach((challenge) => {
      const prevStatus = challengeStatusRef.current.get(challenge.id);
      challengeStatusRef.current.set(challenge.id, challenge.status);

      if (prevStatus !== "active" || challenge.status !== "completed") return;
      if (shownSettlementsRef.current.has(challenge.id)) return;

      shownSettlementsRef.current.add(challenge.id);
      const won = challenge.winnerId === userId;
      setSettlementPopup({
        challengeId: challenge.id,
        won,
        amount: won ? challenge.prize : challenge.stake,
        opponent: challenge.opponent,
      });
    });
  }, [challenges, userId]);

  const tabActive = screen === "detail" || screen === "create" ? "home" : screen;
  const frameStyle = useMemo(() => width > 520 ? styles.desktopFrame : null, [width]);

  const navigate = (target) => {
    setSelectedChallenge(null);
    setScreen(target);
  };

  const openCreate = () => {
    setSelectedChallenge(null);
    setScreen("create");
  };

  const showToast = (message) => {
    setToast(message);
    setTimeout(() => setToast(""), 2200);
  };

  const createChallenge = async ({ opponent, type, stake, duration }) => {
    if (!userId || !profile) return;
    try {
      await createChallengeInFirestore({
        creator: {
          uid: userId,
          displayName: profile.displayName,
          handle: profile.handle,
          initials: profile.initials,
        },
        opponent,
        type,
        stake,
        duration,
      });
      await refreshProfile();
      setScreen("home");
      showToast(`Challenge sent to ${opponent.name.split(" ")[0]}`);
      if (!dailyQuests.firstChallenge) {
        completeDailyQuest(userId, DAILY_QUEST_KEYS.FIRST_CHALLENGE)
          .then(() => refreshProfile())
          .catch(() => {});
      }
    } catch (error) {
      showToast(error.message ?? "Could not create challenge.");
    }
  };

  const handleAcceptChallenge = async () => {
    if (!selectedChallenge || !userId) return;
    try {
      await acceptChallenge(selectedChallenge.id, userId);
      await refreshProfile();
      showToast("Challenge accepted — game on!");
    } catch (error) {
      showToast(error.message ?? "Could not accept challenge.");
    }
  };

  const handleLeaveChallenge = () => {
    if (!selectedChallenge || !userId) return;
    const label = selectedChallenge.status === "pending"
      ? selectedChallenge.isCreator
        ? "Cancel this challenge?"
        : "Decline this challenge?"
      : "Leave this challenge?";
    const message = selectedChallenge.status === "pending"
      ? "Your stake will be refunded."
      : "Neither player has submitted yet — both stakes will be refunded.";

    Alert.alert(label, message, [
      { text: "Keep challenge", style: "cancel" },
      {
        text: selectedChallenge.status === "pending" && !selectedChallenge.isCreator ? "Decline" : "Leave",
        style: "destructive",
        onPress: async () => {
          try {
            await leaveChallenge(selectedChallenge.id, userId);
            await refreshProfile();
            setSelectedChallenge(null);
            setScreen("home");
            showToast("Challenge removed");
          } catch (error) {
            showToast(error.message ?? "Could not leave challenge.");
          }
        },
      },
    ]);
  };

  const handleForfeitChallenge = () => {
    if (!selectedChallenge || !userId) return;
    Alert.alert(
      "Forfeit this challenge?",
      `${selectedChallenge.opponent} wins the $${selectedChallenge.prize} pot and your $${selectedChallenge.stake} stake.`,
      [
        { text: "Keep playing", style: "cancel" },
        {
          text: "Forfeit",
          style: "destructive",
          onPress: async () => {
            try {
              await forfeitChallenge(selectedChallenge.id, userId);
              await refreshProfile();
              setSelectedChallenge(null);
              setScreen("home");
              showToast("Challenge forfeited");
            } catch (error) {
              showToast(error.message ?? "Could not forfeit challenge.");
            }
          },
        },
      ]
    );
  };

  const dismissSettlementPopup = () => {
    setSettlementPopup(null);
    refreshProfile();
  };

  const finishPushupSession = async (reps) => {
    const target = recordingChallenge;
    setRecordingChallenge(null);
    if (!target || reps <= 0) return;
    if (target.id !== BLOCKS_PRACTICE.id && userId) {
      try {
        await submitChallengeScore(target.id, userId, reps);
      } catch {
        showToast("Score saved locally but sync failed.");
      }
    }
    showToast(`Logged ${reps} push-up${reps === 1 ? "" : "s"}`);
  };

  const finishScreenTimeSession = async (minutes) => {
    const target = blockingChallenge;
    setBlockingChallenge(null);
    if (!target || minutes < 0) return;
    if (userId) {
      try {
        await submitChallengeScore(target.id, userId, minutes);
      } catch {
        showToast("Score saved locally but sync failed.");
      }
    }
    showToast(`Logged ${minutes} min screen time`);
  };

  const finishGameSession = async (score) => {
    const target = playingChallenge;
    setPlayingChallenge(null);
    if (!target) return;

    if (target.type === "Blocks" && userId && score > 0) {
      try {
        const prevBest = profile?.blocksBestScore ?? 0;
        const { beatHighScore } = await recordBlocksQuestScore(userId, score, prevBest);
        if (beatHighScore) await refreshProfile();
      } catch {
        // Quest sync is best-effort.
      }
    }

    if (target.id === BLOCKS_PRACTICE.id) {
      if (score > 0) showToast(`Practice score: ${score} pts`);
      return;
    }

    if (userId) {
      try {
        const result = await submitChallengeScore(target.id, userId, score);
        if (result?.bothSubmitted && result.status === "active") {
          autoSettlingRef.current.add(target.id);
          const settled = await settleChallenge(target.id);
          if (settled?.winnerId === userId) {
            await claimChallengePrize(target.id, userId);
          }
          await refreshProfile();
          if (settled && !shownSettlementsRef.current.has(target.id)) {
            challengeStatusRef.current.set(target.id, "completed");
            shownSettlementsRef.current.add(target.id);
            const won = settled.winnerId === userId;
            setSettlementPopup({
              challengeId: target.id,
              won,
              amount: won ? target.prize : target.stake,
              opponent: target.opponent,
            });
          }
        }
      } catch {
        showToast("Score saved locally but sync failed.");
      }
    }

    showToast(
      target.type === "Blocks"
        ? `Posted ${score} pts`
        : `Posted ${score} pts across 3 runs`
    );
  };

  return (
    <View style={styles.page}>
      <StatusBar barStyle="dark-content" backgroundColor={C.white} />
      <View style={[styles.appFrame, frameStyle]}>
        <View style={styles.safeTop} />
        <View style={styles.screen}>
          {screen === "home" ? (
            <HomeScreen
              balance={balance}
              challenges={liveChallenges}
              userInitials={profile?.initials}
              dailyQuests={dailyQuests}
              onWallet={() => setScreen("wallet")}
              onCreate={() => setScreen("create")}
              onPlayBlocks={() => setPlayingChallenge(BLOCKS_PRACTICE)}
              onChallenge={(item) => {
                setSelectedChallenge(item);
                setScreen("detail");
              }}
            />
          ) : null}
          {screen === "detail" && selectedChallenge ? (
            <DetailScreen
              item={selectedChallenge}
              userInitials={profile?.initials}
              onAccept={handleAcceptChallenge}
              onLeave={handleLeaveChallenge}
              onForfeit={handleForfeitChallenge}
              onRecord={() => setRecordingChallenge(selectedChallenge)}
              onBlock={() => setBlockingChallenge(selectedChallenge)}
              onPlay={() => setPlayingChallenge(selectedChallenge)}
            />
          ) : null}
          {screen === "create" ? (
            <CreateScreen
              onClose={() => setScreen("home")}
              onCreated={createChallenge}
              friends={friends}
              onNeedFriends={() => setScreen("friends")}
            />
          ) : null}
          {screen === "wallet" ? (
            <WalletScreen
              balance={balance}
              onAdd={async (amount) => {
                try {
                  if (userId) await depositToWallet(userId, amount);
                  else setBalance(balance + amount);
                  await refreshProfile();
                  showToast(`$${amount} added to your balance`);
                  if (userId && amount > 0 && !dailyQuests.addFunds) {
                    completeDailyQuest(userId, DAILY_QUEST_KEYS.ADD_FUNDS)
                      .then(() => refreshProfile())
                      .catch(() => {});
                  }
                } catch (error) {
                  showToast(error.message ?? "Could not add funds.");
                }
              }}
            />
          ) : null}
          {screen === "friends" ? (
            <FriendsScreen
              profile={profile}
              friends={friends}
              loading={friendsLoading}
              onAddFriend={async (handle) => {
                const friend = await addFriendByHandle(userId, handle);
                showToast(`Added ${friend.displayName ?? friend.handle}`);
              }}
              onRemoveFriend={(friendUid) => removeFriend(userId, friendUid).then(() => showToast("Friend removed"))}
              onSignOut={signOut}
            />
          ) : null}
        </View>
        <BottomTabs active={tabActive} onChange={navigate} onCreate={openCreate} />
        {toast ? (
          <View style={styles.toast}>
            <AppIcon name="checkmark-circle" color={C.white} size={19} />
            <Text style={styles.toastText}>{toast}</Text>
          </View>
        ) : null}
      </View>
      <SettlementPopup
        visible={Boolean(settlementPopup)}
        popupId={settlementPopup?.challengeId}
        won={settlementPopup?.won}
        amount={settlementPopup?.amount ?? 0}
        opponent={settlementPopup?.opponent ?? "your opponent"}
        onDismiss={dismissSettlementPopup}
      />
      {recordingChallenge ? (
        <View style={StyleSheet.absoluteFill}>
          <PushupSession
            challenge={recordingChallenge}
            onClose={() => setRecordingChallenge(null)}
            onFinish={finishPushupSession}
          />
        </View>
      ) : null}
      {blockingChallenge ? (
        <View style={StyleSheet.absoluteFill}>
          <ScreenTimeSession
            challenge={blockingChallenge}
            onClose={() => setBlockingChallenge(null)}
            onFinish={finishScreenTimeSession}
          />
        </View>
      ) : null}
      {playingChallenge ? (
        <View style={[StyleSheet.absoluteFill, styles.gameOverlay]}>
          {playingChallenge.type === "Blocks" ? (
            <BlockSession
              challenge={playingChallenge}
              onClose={() => setPlayingChallenge(null)}
              onFinish={finishGameSession}
            />
          ) : (
            <FlappySession
              challenge={playingChallenge}
              onClose={() => setPlayingChallenge(null)}
              onFinish={finishGameSession}
            />
          )}
        </View>
      ) : null}
    </View>
  );
}

const font = {
  regular: "PlusJakartaSans_400Regular",
  medium: "PlusJakartaSans_500Medium",
  semibold: "PlusJakartaSans_600SemiBold",
  bold: "PlusJakartaSans_700Bold",
  extra: "PlusJakartaSans_800ExtraBold",
  display: "Anton_400Regular",
};

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: Platform.OS === "web" ? C.surface : C.white,
    alignItems: "center",
  },
  appFrame: {
    flex: 1,
    width: "100%",
    backgroundColor: C.white,
    overflow: "hidden",
    position: "relative",
  },
  desktopFrame: {
    maxWidth: 430,
    maxHeight: 900,
    marginVertical: 24,
    borderRadius: 36,
    borderWidth: 1,
    borderColor: C.border,
    shadowColor: C.black,
    shadowOpacity: 0.12,
    shadowRadius: 34,
    shadowOffset: { width: 0, height: 18 },
  },
  safeTop: { height: Platform.OS === "web" ? 18 : 50, backgroundColor: C.white },
  screen: { flex: 1 },
  loading: { flex: 1, backgroundColor: C.white },
  gameOverlay: { zIndex: 100, elevation: 100 },
  scrollContent: { paddingHorizontal: 22, paddingBottom: 130 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 14,
    marginBottom: 24,
  },
  topBarTitleRow: { flexDirection: "row", alignItems: "center", flex: 1 },
  topBarCopy: { flexShrink: 1 },
  eyebrow: {
    fontFamily: font.bold,
    fontSize: 10,
    letterSpacing: 1.4,
    color: C.muted,
    marginBottom: 4,
  },
  screenTitle: { fontFamily: font.extra, fontSize: 27, letterSpacing: -1.1, color: C.black },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
    outlineStyle: "none",
  },
  iconButtonGhost: { width: 44, height: 44 },
  pressed: { opacity: 0.55, transform: [{ scale: 0.97 }] },
  cardPressed: { opacity: 0.8, transform: [{ scale: 0.99 }] },
  balancePill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.surface,
    borderRadius: 24,
    paddingVertical: 7,
    paddingLeft: 7,
    paddingRight: 13,
    gap: 7,
    outlineStyle: "none",
  },
  balanceCoin: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },
  balanceCoinText: { fontFamily: font.bold, fontSize: 14, color: C.black },
  balanceText: { fontFamily: font.bold, fontSize: 13, color: C.black },
  marqueeWrap: {
    marginHorizontal: -22,
    marginTop: 2,
    marginBottom: 22,
  },
  marqueeSet: { flexDirection: "row", alignItems: "center", paddingHorizontal: 17 },
  marqueeChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: "#ECECEC",
    borderRadius: 19,
    paddingVertical: 8,
    paddingHorizontal: 14,
    marginHorizontal: 5,
  },
  marqueeChipText: { fontFamily: font.bold, fontSize: 9, letterSpacing: 1.2, color: "#3A3A3A" },
  statsCard: {
    backgroundColor: C.white,
    borderRadius: 24,
    paddingHorizontal: 22,
    paddingVertical: 22,
    marginBottom: 28,
    borderWidth: 1,
    borderColor: "#EFEFEF",
    shadowColor: "#000000",
    shadowOpacity: 0.04,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
  },
  questCard: {
    backgroundColor: C.white,
    borderRadius: 24,
    padding: 20,
    marginTop: 16,
    marginBottom: 28,
    borderWidth: 1,
    borderColor: "#EFEFEF",
    shadowColor: "#000000",
    shadowOpacity: 0.04,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
  },
  questHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 14 },
  questTitle: { fontFamily: font.extra, fontSize: 17, letterSpacing: -0.4, color: C.black },
  questProgress: { fontFamily: font.bold, fontSize: 11, color: C.muted },
  questTrack: { height: 6, borderRadius: 3, backgroundColor: C.surface, overflow: "hidden", marginBottom: 16 },
  questFill: { width: "5%", height: "100%", borderRadius: 3, backgroundColor: C.black },
  questRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.surface,
    borderRadius: 16,
    paddingVertical: 13,
    paddingHorizontal: 14,
    marginBottom: 10,
  },
  questRowDone: { backgroundColor: "#F0F0F0", opacity: 0.92 },
  questRowReward: { backgroundColor: C.black, marginBottom: 0 },
  questCheck: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },
  questCheckDone: { backgroundColor: C.black, borderColor: C.black },
  questReward: { width: 24, height: 24, borderRadius: 12, backgroundColor: C.black, alignItems: "center", justifyContent: "center" },
  questRewardDone: { backgroundColor: "rgba(255,255,255,0.2)" },
  questLabel: { flex: 1, fontFamily: font.semibold, fontSize: 14, color: C.black, marginLeft: 12 },
  questLabelDone: { color: C.muted, textDecorationLine: "line-through" },
  questLabelLight: { color: C.white },
  statsPrimary: {},
  statsLabel: { fontFamily: font.semibold, fontSize: 12, color: C.muted, letterSpacing: -0.1 },
  statsPrimaryValue: { fontFamily: font.extra, fontSize: 40, color: C.black, letterSpacing: -2, marginTop: 6 },
  statsPrimaryCaption: { fontFamily: font.medium, fontSize: 12, color: C.muted, marginTop: 4 },
  statsDivider: { height: 1, backgroundColor: "#F1F1F1", marginHorizontal: -22, marginTop: 20 },
  statsRow: { flexDirection: "row", alignItems: "center", marginTop: 18 },
  statsItem: { flex: 1 },
  statsItemValue: { fontFamily: font.extra, fontSize: 22, color: C.black, letterSpacing: -0.9 },
  statsItemLabel: { fontFamily: font.medium, fontSize: 12, color: C.muted, marginTop: 3 },
  statsItemDivider: { width: 1, height: 32, backgroundColor: "#F1F1F1", marginHorizontal: 18 },
  liveTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: C.surface,
    borderRadius: 13,
    paddingVertical: 5,
    paddingHorizontal: 10,
  },
  liveDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: C.black },
  liveTagText: { fontFamily: font.bold, fontSize: 8, letterSpacing: 1.1, color: "#3A3A3A" },
  dotGrid: { position: "absolute", top: 22, left: 24, right: 24, height: 150, justifyContent: "space-between" },
  dotRow: { flexDirection: "row", justifyContent: "space-between" },
  dot: { width: 2.5, height: 2.5, borderRadius: 1.25, backgroundColor: "rgba(255,255,255,0.08)" },
  roundAction: {
    marginLeft: "auto",
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "#292929",
    alignItems: "center",
    justifyContent: "center",
    outlineStyle: "none",
  },
  sectionHeader: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginBottom: 16 },
  sectionTitle: { fontFamily: font.extra, fontSize: 17, letterSpacing: -0.4 },
  sectionMeta: { fontFamily: font.bold, fontSize: 9, letterSpacing: 1.2, color: C.muted },
  emptyCard: {
    minHeight: 352,
    borderRadius: 34,
    paddingHorizontal: 25,
    paddingVertical: 25,
    alignItems: "flex-start",
    justifyContent: "flex-end",
    overflow: "hidden",
  },
  versusRowEmpty: { position: "absolute", top: 25, right: 25, flexDirection: "row", alignItems: "center" },
  versusAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: C.black,
    alignItems: "center",
    justifyContent: "center",
  },
  versusAvatarOpponent: {
    backgroundColor: "#1C1C1E",
    borderWidth: 2,
    borderColor: C.white,
  },
  versusAvatarText: { fontFamily: font.extra, fontSize: 15, color: C.white, letterSpacing: 0.3 },
  versusVs: {
    fontFamily: font.display,
    fontSize: 27,
    color: C.black,
    letterSpacing: 1,
    marginHorizontal: 11,
    transform: [{ skewX: "-9deg" }],
  },
  emptyOverline: { fontFamily: font.bold, color: "rgba(10,12,20,0.4)", fontSize: 8, letterSpacing: 1.5, marginBottom: 11 },
  emptyTitle: { maxWidth: 305, fontFamily: font.extra, color: C.black, fontSize: 31, lineHeight: 35, letterSpacing: -1.6, marginBottom: 13 },
  emptyCopy: {
    maxWidth: 285,
    fontFamily: font.regular,
    fontSize: 11,
    lineHeight: 18,
    color: "rgba(10,12,20,0.5)",
    textAlign: "left",
    marginBottom: 22,
  },
  shimmerBtn: {
    minHeight: 54,
    borderRadius: 20,
    backgroundColor: C.white,
    paddingHorizontal: 22,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    overflow: "hidden",
    outlineStyle: "none",
  },
  shimmerBtnText: { fontFamily: font.bold, fontSize: 13, color: C.black },
  challengeCardWrap: {
    marginBottom: 14,
    borderRadius: 34,
    shadowColor: "#D4A5C8",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.28,
    shadowRadius: 18,
    elevation: 5,
    outlineStyle: "none",
  },
  challengeCard: {
    borderRadius: 34,
    padding: 22,
    overflow: "hidden",
    minHeight: 210,
  },
  cardHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 18 },
  typePillGlass: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(255,255,255,0.58)",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.75)",
  },
  cardMetaPill: {
    backgroundColor: "rgba(255,255,255,0.42)",
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.55)",
  },
  cardMetaText: { fontFamily: font.bold, fontSize: 10, color: "rgba(10,12,20,0.55)", letterSpacing: 0.5 },
  typePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: C.white,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 20,
  },
  typePillText: { fontFamily: font.semibold, fontSize: 11 },
  timeText: { fontFamily: font.bold, fontSize: 10, color: C.muted, letterSpacing: 0.4 },
  versusRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 18 },
  cardTitleBlock: { flex: 1, paddingRight: 14 },
  cardKicker: { fontFamily: font.bold, fontSize: 9, letterSpacing: 1.2, color: "rgba(10,12,20,0.42)", marginBottom: 6 },
  cardTitle: { fontFamily: font.extra, fontSize: 20, letterSpacing: -0.7, lineHeight: 24, color: C.black },
  cardScorePanel: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.48)",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.65)",
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 14,
  },
  cardScoreSide: { flex: 1 },
  cardScoreSideRight: { alignItems: "flex-end" },
  cardScoreDivider: { width: 1, height: 36, backgroundColor: "rgba(10,12,20,0.08)", marginHorizontal: 12 },
  cardScoreValue: { fontFamily: font.extra, fontSize: 32, letterSpacing: -1.6, color: "rgba(10,12,20,0.35)" },
  cardScoreValueOpp: { fontFamily: font.extra, fontSize: 32, letterSpacing: -1.6, color: "rgba(10,12,20,0.35)" },
  cardScoreValueLead: { color: C.black },
  cardScoreUnit: { fontFamily: font.medium, fontSize: 10, color: "rgba(10,12,20,0.45)", marginTop: 2 },
  cardProgressWrap: { marginBottom: 2 },
  cardFooter: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 12 },
  trendPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: "rgba(255,255,255,0.4)",
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
  },
  trendDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "rgba(10,12,20,0.2)" },
  trendDotLead: { backgroundColor: C.black },
  stakePill: {
    backgroundColor: C.black,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
  },
  stakePillText: { fontFamily: font.bold, fontSize: 10, color: C.white, letterSpacing: 0.3 },
  heroWrap: {
    marginBottom: 16,
    borderRadius: 36,
    shadowColor: "#C4A5D8",
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.32,
    shadowRadius: 24,
    elevation: 7,
    outlineStyle: "none",
  },
  hero: {
    borderRadius: 36,
    padding: 24,
    overflow: "hidden",
  },
  heroTopRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 18 },
  heroLivePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: "rgba(255,255,255,0.5)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.7)",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  heroLiveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#E0457B" },
  heroLiveText: { fontFamily: font.bold, fontSize: 10, color: "rgba(10,12,20,0.6)", letterSpacing: 0.4 },
  heroGoal: { fontFamily: font.extra, fontSize: 23, lineHeight: 27, letterSpacing: -0.9, color: C.black, marginBottom: 22 },
  heroVsRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 20 },
  heroPlayer: { flex: 1, alignItems: "center" },
  heroPlayerName: { fontFamily: font.bold, fontSize: 12, color: "rgba(10,12,20,0.6)", marginTop: 9, maxWidth: 96 },
  heroScore: { fontFamily: font.extra, fontSize: 44, letterSpacing: -2, color: "rgba(10,12,20,0.32)", marginTop: 2 },
  heroScoreLead: { color: C.black },
  heroVs: {
    fontFamily: font.display,
    fontSize: 30,
    color: C.black,
    letterSpacing: 1,
    marginHorizontal: 6,
    transform: [{ skewX: "-9deg" }],
  },
  heroLeadBar: { marginBottom: 16 },
  heroFooter: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 20 },
  heroCta: {
    minHeight: 52,
    borderRadius: 18,
    backgroundColor: C.black,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
  },
  heroCtaText: { fontFamily: font.bold, fontSize: 14, color: C.white, letterSpacing: 0.2 },
  statStrip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.white,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#EFEFEF",
    paddingVertical: 16,
    paddingHorizontal: 18,
    marginBottom: 28,
  },
  statStripItem: { flex: 1, alignItems: "center" },
  statStripValue: { fontFamily: font.extra, fontSize: 20, color: C.black, letterSpacing: -0.8 },
  statStripLabel: { fontFamily: font.medium, fontSize: 11, color: C.muted, marginTop: 3 },
  statStripDivider: { width: 1, height: 30, backgroundColor: "#F1F1F1" },
  avatar: { backgroundColor: C.border, alignItems: "center", justifyContent: "center" },
  avatarDark: { backgroundColor: C.black },
  avatarText: { fontFamily: font.extra, fontSize: 11, color: C.black },
  avatarTextDark: { color: C.white },
  scoreRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 11 },
  scoreRight: { alignItems: "flex-end" },
  scoreValue: { fontFamily: font.extra, fontSize: 29, letterSpacing: -1.5 },
  opponentScore: { fontFamily: font.bold, fontSize: 19, letterSpacing: -0.7, color: "#555555" },
  scoreUnit: { fontFamily: font.medium, fontSize: 10, color: C.muted, marginTop: -2 },
  progressTrack: { height: 7, borderRadius: 4, backgroundColor: C.border, overflow: "hidden" },
  progressTrackGlass: { height: 6, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.42)" },
  progressFill: { height: "100%", borderRadius: 4, backgroundColor: C.black },
  progressFillGlass: { borderRadius: 999 },
  progressFillSoft: { backgroundColor: "#565656" },
  trendText: { fontFamily: font.semibold, fontSize: 10, color: "rgba(10,12,20,0.62)" },
  stakeText: { fontFamily: font.bold, fontSize: 10 },
  historyCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 22,
    padding: 18,
    marginTop: 8,
  },
  historyKicker: { fontFamily: font.bold, fontSize: 8, color: C.muted, letterSpacing: 1.1, marginBottom: 5 },
  historyTitle: { fontFamily: font.semibold, fontSize: 13 },
  winBadge: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.black, alignItems: "center", justifyContent: "center" },
  winBadgeText: { color: C.white, fontFamily: font.extra, fontSize: 14 },
  detailIntro: { marginTop: 4, marginBottom: 20 },
  detailGoal: {
    fontFamily: font.extra,
    fontSize: 28,
    lineHeight: 32,
    letterSpacing: -1.2,
    color: C.black,
  },
  detailMeta: {
    fontFamily: font.medium,
    fontSize: 13,
    color: C.muted,
    marginTop: 8,
  },
  detailPotBadge: {
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: "center",
    minWidth: 72,
    overflow: "hidden",
  },
  detailPotAmount: { fontFamily: font.extra, fontSize: 18, color: C.black, letterSpacing: -0.5 },
  detailPotLabel: { fontFamily: font.bold, fontSize: 7, color: "#555555", letterSpacing: 1.1, marginTop: 2 },
  detailScoreboard: {
    borderRadius: 24,
    paddingVertical: 24,
    paddingHorizontal: 16,
    marginBottom: 20,
    overflow: "hidden",
  },
  detailScoreRow: { flexDirection: "row", alignItems: "center" },
  detailScoreCol: { flex: 1, alignItems: "center", gap: 6 },
  detailScoreColRight: { alignItems: "center" },
  detailScoreCenter: { alignItems: "center", paddingHorizontal: 8, minWidth: 64 },
  detailScoreVs: { fontFamily: font.extra, fontSize: 13, color: C.muted, letterSpacing: 1 },
  detailScoreStatus: { fontFamily: font.bold, fontSize: 10, color: C.muted, letterSpacing: 0.5, marginTop: 4 },
  detailScoreName: { fontFamily: font.bold, fontSize: 13, color: C.black, marginTop: 4 },
  detailScoreValue: { fontFamily: font.extra, fontSize: 36, letterSpacing: -1.5, color: C.black, marginTop: 2 },
  detailScoreValueLead: { color: C.black },
  detailScoreValueTrail: { color: "#B0B0B8" },
  detailScoreUnit: { fontFamily: font.medium, fontSize: 11, color: C.muted, textTransform: "lowercase" },
  textWhite: { color: C.white },
  detailActions: { gap: 10, marginTop: 4 },
  secondaryButton: { borderRadius: 22, height: 55, backgroundColor: C.surface, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9, outlineStyle: "none" },
  secondaryButtonText: { fontFamily: font.bold, fontSize: 13 },
  recordButton: { borderRadius: 22, height: 55, backgroundColor: C.black, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9, outlineStyle: "none" },
  recordButtonText: { fontFamily: font.bold, fontSize: 13, color: C.white },
  leaveButton: {
    borderRadius: 22,
    height: 55,
    backgroundColor: "rgba(214,69,69,0.08)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    outlineStyle: "none",
  },
  leaveButtonText: { fontFamily: font.bold, fontSize: 13, color: "#D64545" },
  forfeitButton: {
    borderRadius: 22,
    height: 55,
    borderWidth: 1,
    borderColor: "rgba(214,69,69,0.35)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    outlineStyle: "none",
  },
  forfeitButtonText: { fontFamily: font.bold, fontSize: 13, color: "#D64545" },
  settledBanner: {
    backgroundColor: C.surface,
    borderRadius: 18,
    padding: 16,
    alignItems: "center",
  },
  settledBannerText: { fontFamily: font.medium, fontSize: 13, color: C.muted },
  settlementOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 100,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
  },
  settlementBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  settlementCard: {
    width: "100%",
    maxWidth: 340,
    backgroundColor: C.white,
    borderRadius: 32,
    paddingHorizontal: 28,
    paddingTop: 32,
    paddingBottom: 24,
    alignItems: "center",
  },
  settlementBadge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  settlementBadgeWin: { backgroundColor: "#E8F9EE" },
  settlementBadgeLoss: { backgroundColor: "#FDEEEE" },
  settlementEyebrow: { fontFamily: font.bold, fontSize: 10, letterSpacing: 1.4, color: C.muted, marginBottom: 6 },
  settlementTitle: { fontFamily: font.extra, fontSize: 24, letterSpacing: -0.8, textAlign: "center", marginBottom: 12 },
  settlementAmount: { fontFamily: font.extra, fontSize: 56, letterSpacing: -3, marginBottom: 10 },
  settlementAmountWin: { color: "#1A9E4B" },
  settlementAmountLoss: { color: "#D64545" },
  settlementCopy: {
    fontFamily: font.regular,
    fontSize: 13,
    color: C.muted,
    textAlign: "center",
    lineHeight: 19,
  },
  settlementHint: {
    fontFamily: font.medium,
    fontSize: 11,
    color: C.muted,
    textAlign: "center",
    marginTop: 20,
  },
  modalScreen: { flex: 1, backgroundColor: C.white },
  modalHeader: { height: 66, paddingHorizontal: 22, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  modalTitle: { fontFamily: font.bold, fontSize: 14 },
  stepCount: { width: 44, textAlign: "right", fontFamily: font.bold, fontSize: 11, color: C.muted },
  stepRail: { flexDirection: "row", gap: 6, paddingHorizontal: 22 },
  stepSegment: { flex: 1, height: 2, borderRadius: 1, backgroundColor: C.border },
  stepSegmentActive: { backgroundColor: C.black },
  modalContent: { paddingHorizontal: 22, paddingTop: 38, paddingBottom: 120 },
  formTitle: { fontFamily: font.extra, fontSize: 36, lineHeight: 40, letterSpacing: -2, maxWidth: 350 },
  formSubtitle: { fontFamily: font.regular, color: "#666666", fontSize: 13, marginTop: 8, marginBottom: 25 },
  searchInput: { backgroundColor: C.surface, borderRadius: 20, paddingHorizontal: 17, height: 56, fontFamily: font.medium, fontSize: 13, marginBottom: 8, outlineStyle: "none" },
  optionStack: { gap: 0 },
  gameTileWide: { width: "100%", height: 132, borderRadius: 24, overflow: "hidden", marginBottom: 12 },
  gameTileSelected: { borderWidth: 3, borderColor: C.black },
  gameTileFill: { ...StyleSheet.absoluteFillObject, padding: 16, justifyContent: "space-between" },
  gameTileTopRow: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between" },
  gameTileBottom: { flexDirection: "row", alignItems: "center", gap: 12 },
  gameTileBottomText: { flex: 1 },
  tileTitle: { fontFamily: font.extra, fontSize: 19, color: C.white, letterSpacing: -0.4 },
  tileTitleFeatured: { fontSize: 28, letterSpacing: -1 },
  tileDetail: { fontFamily: font.semibold, fontSize: 11, color: "rgba(255,255,255,0.9)", marginTop: 3 },
  tileRibbon: { backgroundColor: "rgba(0,0,0,0.28)", borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 },
  tileRibbonText: { fontFamily: font.bold, fontSize: 9, color: C.white, letterSpacing: 1.4 },
  tileCheck: { width: 28, height: 28, borderRadius: 14, backgroundColor: C.white, alignItems: "center", justifyContent: "center" },
  optionRow: {
    minHeight: 76,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    borderRadius: 0,
    paddingHorizontal: 4,
    paddingVertical: 13,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    outlineStyle: "none",
  },
  optionSelected: { borderBottomColor: C.black, borderBottomWidth: 2, backgroundColor: C.white },
  optionLeft: { flexDirection: "row", alignItems: "center", gap: 12 },
  optionIcon: { width: 44, height: 44, borderRadius: 17, backgroundColor: C.surface, alignItems: "center", justifyContent: "center" },
  optionTitle: { fontFamily: font.bold, fontSize: 14 },
  optionSubtitle: { fontFamily: font.regular, fontSize: 10, color: C.muted, marginTop: 3 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: C.border, alignItems: "center", justifyContent: "center" },
  radioSelected: { borderColor: C.black },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.black },
  fieldLabel: { fontFamily: font.bold, fontSize: 9, letterSpacing: 1.1, color: C.muted, marginTop: 5, marginBottom: 10 },
  stakeGrid: { flexDirection: "row", gap: 8, marginBottom: 27 },
  stakeOption: { flex: 1, height: 49, borderRadius: 18, backgroundColor: C.surface, alignItems: "center", justifyContent: "center", outlineStyle: "none" },
  stakeOptionActive: { backgroundColor: C.black },
  stakeOptionText: { fontFamily: font.bold, fontSize: 14 },
  summaryCard: { marginTop: 20, borderRadius: 24, backgroundColor: C.black, padding: 22, alignItems: "center" },
  summaryKicker: { fontFamily: font.bold, fontSize: 8, letterSpacing: 1.3, color: C.muted },
  summaryAmount: { fontFamily: font.extra, fontSize: 40, color: C.white, letterSpacing: -2, marginVertical: 3 },
  summaryDetail: { fontFamily: font.medium, fontSize: 10, color: C.muted },
  termsScreen: { marginTop: -18 },
  termsEyebrow: { fontFamily: font.bold, fontSize: 8, letterSpacing: 1.5, color: C.muted, textAlign: "center" },
  termsAmountArea: { height: 105, alignItems: "center", justifyContent: "center", flexDirection: "row" },
  termsCurrency: { fontFamily: font.extra, fontSize: 38, letterSpacing: -1.5, marginRight: 2 },
  termsAmount: { fontFamily: font.extra, fontSize: 68, letterSpacing: -4.5 },
  termsHelper: { fontFamily: font.medium, fontSize: 9, color: C.muted, textAlign: "center", marginTop: -11, marginBottom: 20 },
  termsQuickAmounts: { flexDirection: "row", gap: 8, marginBottom: 13 },
  termsNumpad: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 15, marginBottom: 10 },
  termsNumKey: { width: "33.3333%", height: 53, alignItems: "center", justifyContent: "center", borderRadius: 18, outlineStyle: "none" },
  termsNumKeyText: { fontFamily: font.semibold, fontSize: 27, letterSpacing: -1 },
  durationHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 4, marginBottom: 10 },
  winnerTakeText: { fontFamily: font.bold, fontSize: 9, color: "#555555" },
  durationPills: { flexDirection: "row", gap: 8 },
  durationPill: { flex: 1, height: 42, borderRadius: 18, backgroundColor: C.surface, alignItems: "center", justifyContent: "center", outlineStyle: "none" },
  durationPillActive: { backgroundColor: C.black },
  durationPillText: { fontFamily: font.bold, fontSize: 10, color: C.black },
  formatCard: {
    backgroundColor: C.surface,
    borderRadius: 18,
    padding: 18,
    marginTop: 4,
  },
  formatTitle: { fontFamily: font.bold, fontSize: 16, color: C.black, marginBottom: 6 },
  formatDetail: { fontFamily: font.medium, fontSize: 13, color: C.muted, lineHeight: 20 },
  fixedFooter: {
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: TAB_BAR_CLEARANCE,
    backgroundColor: C.white,
    borderTopWidth: 1,
    borderTopColor: C.border,
  },
  primaryButton: { height: 60, borderRadius: 24, backgroundColor: C.black, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, outlineStyle: "none" },
  primaryButtonPressed: { opacity: 0.78, transform: [{ scale: 0.99 }] },
  primaryButtonText: { fontFamily: font.bold, fontSize: 14, color: C.white },
  walletScreen: { flex: 1, backgroundColor: C.white },
  walletHeader: {
    height: 66,
    paddingHorizontal: 22,
    flexDirection: "row",
    alignItems: "center",
  },
  walletHeaderSide: { flex: 1 },
  walletHeaderSideRight: { alignItems: "flex-end" },
  walletHeaderTitle: { fontFamily: font.bold, fontSize: 17, color: C.black, textAlign: "center" },
  walletBalancePill: { flexDirection: "row", alignItems: "center", backgroundColor: C.surface, borderRadius: 22, padding: 7, paddingRight: 12, gap: 7 },
  walletBalanceText: { fontFamily: font.semibold, fontSize: 11, color: "#555555" },
  walletBody: { flex: 1, paddingTop: 4 },
  walletAmountArea: { alignItems: "center", justifyContent: "center", paddingTop: 40, paddingBottom: 16, paddingHorizontal: 28, width: "100%" },
  walletAmountRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", maxWidth: "100%", overflow: "visible" },
  walletCurrency: { fontFamily: font.extra, fontSize: 48, letterSpacing: -1.5, marginRight: 4, flexShrink: 0 },
  walletAmount: {
    fontFamily: font.extra,
    fontSize: 76,
    letterSpacing: -2,
    color: C.black,
    flexShrink: 1,
    paddingRight: 8,
    overflow: "visible",
  },
  walletAmountPlaceholder: { color: "#D4D4DC" },
  walletNumpadWrap: { marginTop: 52, paddingBottom: 4 },
  quickAmounts: { flexDirection: "row", paddingHorizontal: 22, gap: 8, marginBottom: 17 },
  quickAmount: { flex: 1, height: 43, borderRadius: 20, backgroundColor: C.surface, alignItems: "center", justifyContent: "center", outlineStyle: "none" },
  quickAmountActive: { backgroundColor: C.black },
  quickAmountText: { fontFamily: font.bold, fontSize: 12 },
  numpad: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 35, alignSelf: "center" },
  walletFooter: { paddingHorizontal: 22, paddingBottom: TAB_BAR_CLEARANCE, paddingTop: 0, marginTop: -20 },
  numKey: { width: "33.3333%", height: 67, alignItems: "center", justifyContent: "center", borderRadius: 20, outlineStyle: "none" },
  numKeyPressed: { backgroundColor: C.surface },
  numKeyText: { fontFamily: font.semibold, fontSize: 31, letterSpacing: -1 },
  appleButton: { height: 60, borderRadius: 25, backgroundColor: C.black, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, outlineStyle: "none" },
  buttonDisabled: { backgroundColor: C.muted },
  profileHero: { flexDirection: "row", alignItems: "center", paddingTop: 10, paddingBottom: 32, gap: 18 },
  profileIdentity: { flex: 1, alignItems: "flex-start" },
  profileName: { fontFamily: font.extra, fontSize: 25, letterSpacing: -1 },
  profileJoined: { fontFamily: font.regular, fontSize: 10, color: C.muted, marginTop: 5 },
  profileStatus: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 12 },
  profileStatusDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.black },
  profileStatusText: { fontFamily: font.bold, fontSize: 7, letterSpacing: 1.1, color: "#555555" },
  profileStats: { flexDirection: "row", paddingVertical: 20, marginBottom: 14, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.border },
  profileStat: { flex: 1, alignItems: "flex-start" },
  profileStatValue: { fontFamily: font.extra, fontSize: 30, letterSpacing: -1.4 },
  profileStatLabel: { fontFamily: font.bold, fontSize: 8, color: C.muted, letterSpacing: 1, marginTop: 3 },
  earningsCard: { backgroundColor: C.black, borderRadius: 32, padding: 25, marginBottom: 14, minHeight: 154, justifyContent: "flex-end" },
  earningsKicker: { fontFamily: font.bold, fontSize: 8, color: C.muted, letterSpacing: 1.2 },
  earningsValue: { fontFamily: font.extra, fontSize: 46, letterSpacing: -2.8, color: C.white, marginTop: 8 },
  earningsNote: { fontFamily: font.regular, fontSize: 10, color: C.muted, marginTop: 2 },
  profileMenu: { gap: 0 },
  menuCount: { fontFamily: font.extra, fontSize: 16 },
  friendsEmpty: {
    alignItems: "center",
    paddingVertical: 32,
    paddingHorizontal: 16,
    backgroundColor: C.surface,
    borderRadius: 24,
    marginTop: 8,
  },
  friendsEmptyTitle: { fontFamily: font.bold, fontSize: 16, color: C.black, marginBottom: 6 },
  friendsEmptyCopy: {
    fontFamily: font.regular,
    fontSize: 13,
    color: C.muted,
    textAlign: "center",
    lineHeight: 19,
    marginBottom: 16,
  },
  pendingBanner: {
    backgroundColor: C.surface,
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
    alignItems: "center",
  },
  pendingBannerText: { fontFamily: font.medium, fontSize: 13, color: C.muted },
  tabBar: {
    position: "absolute",
    left: 18,
    right: 18,
    bottom: Platform.OS === "web" ? 18 : 24,
    height: 70,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 29,
    shadowColor: C.black,
    shadowOpacity: 0.12,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  tabButton: { flex: 1, maxWidth: 72, height: 52, borderRadius: 20, alignItems: "center", justifyContent: "center", gap: 4, outlineStyle: "none" },
  tabLabel: { fontFamily: font.semibold, fontSize: 8, color: C.muted },
  tabLabelActive: { color: C.black },
  createTab: { width: 52, height: 52, borderRadius: 21, backgroundColor: C.black, alignItems: "center", justifyContent: "center", marginLeft: 5, outlineStyle: "none" },
  toast: {
    position: "absolute",
    left: 28,
    right: 28,
    bottom: 104,
    minHeight: 49,
    backgroundColor: C.black,
    borderRadius: 20,
    paddingHorizontal: 17,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  toastText: { fontFamily: font.semibold, fontSize: 11, color: C.white },
});
