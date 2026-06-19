// Flappy SFX — short wing flap on each jump.
import { Platform } from "react-native";
import { Audio } from "expo-av";

const FLAP_SOUND = require("../../assets/sounds/flap.wav");

let flapSound = null;

export async function preloadFlappySounds() {
  if (Platform.OS === "web" || flapSound) return;
  try {
    await Audio.setAudioModeAsync({ playsInSilentModeIOS: true });
    const { sound } = await Audio.Sound.createAsync(FLAP_SOUND, { volume: 0.85 });
    flapSound = sound;
  } catch {
    // Audio is optional — game still works without it.
  }
}

export async function unloadFlappySounds() {
  if (!flapSound) return;
  try {
    await flapSound.unloadAsync();
  } catch {
    // ignore
  }
  flapSound = null;
}

export function playFlapSound() {
  if (!flapSound) return;
  flapSound.replayAsync().catch(() => {});
}
