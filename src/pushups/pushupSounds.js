// Push-up session SFX — motivational voice when counting starts.
import { Platform } from "react-native";
import { Audio } from "expo-av";

const START_SOUND = require("../../assets/sounds/pushup-start.mp3");

let startSound = null;

export async function preloadPushupSounds() {
  if (Platform.OS === "web" || startSound) return;
  try {
    await Audio.setAudioModeAsync({ playsInSilentModeIOS: true });
    const { sound } = await Audio.Sound.createAsync(START_SOUND, {
      volume: 1,
      isLooping: true,
    });
    startSound = sound;
  } catch {
    // Audio is optional — session still works without it.
  }
}

export async function unloadPushupSounds() {
  if (!startSound) return;
  try {
    await startSound.stopAsync();
    await startSound.unloadAsync();
  } catch {
    // ignore
  }
  startSound = null;
}

export function playPushupStartSound() {
  if (!startSound) return;
  startSound.setIsLoopingAsync(true).catch(() => {});
  startSound.playFromPositionAsync(0).catch(() => {});
}

export function stopPushupStartSound() {
  if (!startSound) return;
  startSound.stopAsync().catch(() => {});
}
