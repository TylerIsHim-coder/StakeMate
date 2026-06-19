import React, { useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Pressable } from "react-native";

const C = {
  white: "#FFFFFF",
  black: "#000000",
  surface: "#F5F5F5",
  border: "#E0E0E0",
  muted: "#9E9E9E",
};

const font = {
  regular: "PlusJakartaSans_400Regular",
  medium: "PlusJakartaSans_500Medium",
  semibold: "PlusJakartaSans_600SemiBold",
  bold: "PlusJakartaSans_700Bold",
  extra: "PlusJakartaSans_800ExtraBold",
};

function AppIcon({ name, size = 22, color = C.black }) {
  return <Ionicons name={name} size={size} color={color} />;
}

function Tappable({ onPress, onLongPress, style, children }) {
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} style={style}>
      {children}
    </Pressable>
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

function TopBar({ title, eyebrow, right }) {
  return (
    <View style={styles.topBar}>
      <View style={styles.topBarCopy}>
        {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
        <Text style={styles.screenTitle}>{title}</Text>
      </View>
      {right}
    </View>
  );
}

function OptionRow({ title, subtitle, trailing, onPress, onLongPress }) {
  return (
    <Tappable
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [styles.optionRow, pressed && styles.pressed]}
    >
      <View style={styles.optionCopy}>
        <Text style={styles.optionTitle}>{title}</Text>
        {subtitle ? <Text style={styles.optionSubtitle}>{subtitle}</Text> : null}
      </View>
      {trailing}
    </Tappable>
  );
}

export default function FriendsScreen({ profile, friends, loading, onAddFriend, onRemoveFriend, onSignOut }) {
  const [handleInput, setHandleInput] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");

  const submitAdd = async () => {
    if (!handleInput.trim()) return;
    setAdding(true);
    setError("");
    try {
      await onAddFriend(handleInput.trim());
      setHandleInput("");
    } catch (err) {
      setError(err.message ?? "Could not add friend.");
    } finally {
      setAdding(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
      <TopBar
        eyebrow={profile?.handle?.toUpperCase() ?? "@PLAYER"}
        title="Friends"
        right={
          <Tappable onPress={onSignOut} style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
            <AppIcon name="log-out-outline" size={22} />
          </Tappable>
        }
      />

      <View style={styles.addCard}>
        <Text style={styles.addTitle}>Add a friend</Text>
        <Text style={styles.addSubtitle}>Enter their Notch handle to challenge them cross-device.</Text>
        <View style={styles.addRow}>
          <TextInput
            value={handleInput}
            onChangeText={setHandleInput}
            placeholder="@handle"
            placeholderTextColor={C.muted}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.addInput}
          />
          <Tappable
            onPress={submitAdd}
            style={({ pressed }) => [styles.addButton, pressed && styles.pressed, adding && styles.addButtonDisabled]}
          >
            {adding ? (
              <ActivityIndicator color={C.white} size="small" />
            ) : (
              <AppIcon name="person-add" size={20} color={C.white} />
            )}
          </Tappable>
        </View>
        {error ? <Text style={styles.errorText}>{error}</Text> : null}
      </View>

      <Text style={styles.sectionLabel}>YOUR CIRCLE</Text>
      {loading ? (
        <ActivityIndicator style={styles.loader} color={C.black} />
      ) : friends.length === 0 ? (
        <View style={styles.emptyCard}>
          <AppIcon name="people-outline" size={36} color={C.muted} />
          <Text style={styles.emptyTitle}>No friends yet</Text>
          <Text style={styles.emptyCopy}>Add someone by handle to send them a challenge.</Text>
        </View>
      ) : (
        friends.map((friend) => (
          <OptionRow
            key={friend.uid}
            title={friend.name}
            subtitle={`${friend.handle} · ${friend.record}`}
            trailing={<Avatar initials={friend.initials} size={42} dark />}
            onPress={() => {}}
            onLongPress={() => onRemoveFriend?.(friend.uid)}
          />
        ))
      )}

      {friends.length > 0 ? (
        <Text style={styles.hint}>Long-press a friend to remove them.</Text>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: { paddingHorizontal: 22, paddingBottom: 130 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 14,
    marginBottom: 24,
  },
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
  },
  pressed: { opacity: 0.55 },
  addCard: {
    backgroundColor: C.white,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#EFEFEF",
    padding: 18,
    marginBottom: 24,
  },
  addTitle: { fontFamily: font.extra, fontSize: 18, letterSpacing: -0.5, color: C.black },
  addSubtitle: { fontFamily: font.regular, fontSize: 13, color: C.muted, marginTop: 6, lineHeight: 19 },
  addRow: { flexDirection: "row", gap: 10, marginTop: 14 },
  addInput: {
    flex: 1,
    backgroundColor: C.surface,
    borderRadius: 18,
    paddingHorizontal: 16,
    height: 52,
    fontFamily: font.medium,
    fontSize: 14,
  },
  addButton: {
    width: 52,
    height: 52,
    borderRadius: 18,
    backgroundColor: C.black,
    alignItems: "center",
    justifyContent: "center",
  },
  addButtonDisabled: { opacity: 0.6 },
  errorText: { fontFamily: font.medium, fontSize: 12, color: "#D64545", marginTop: 10 },
  sectionLabel: {
    fontFamily: font.bold,
    fontSize: 9,
    letterSpacing: 1.3,
    color: C.muted,
    marginBottom: 12,
  },
  loader: { marginVertical: 32 },
  emptyCard: {
    alignItems: "center",
    paddingVertical: 40,
    paddingHorizontal: 24,
    backgroundColor: C.surface,
    borderRadius: 24,
  },
  emptyTitle: { fontFamily: font.bold, fontSize: 16, color: C.black, marginTop: 14 },
  emptyCopy: {
    fontFamily: font.regular,
    fontSize: 13,
    color: C.muted,
    textAlign: "center",
    marginTop: 6,
    lineHeight: 19,
  },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#F0F0F0",
  },
  optionCopy: { flex: 1, paddingRight: 12 },
  optionTitle: { fontFamily: font.semibold, fontSize: 15, color: C.black },
  optionSubtitle: { fontFamily: font.regular, fontSize: 12, color: C.muted, marginTop: 3 },
  avatar: { backgroundColor: C.border, alignItems: "center", justifyContent: "center" },
  avatarDark: { backgroundColor: C.black },
  avatarText: { fontFamily: font.extra, fontSize: 11, color: C.black },
  avatarTextDark: { color: C.white },
  hint: {
    fontFamily: font.regular,
    fontSize: 11,
    color: C.muted,
    textAlign: "center",
    marginTop: 16,
  },
});
