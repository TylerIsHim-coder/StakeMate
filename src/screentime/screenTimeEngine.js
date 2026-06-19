// Screen time challenge logic — tracks minutes spent off the blocking session.

export const BLOCKABLE_APPS = [
  { id: "instagram", name: "Instagram", icon: "logo-instagram", color: "#E1306C" },
  { id: "tiktok", name: "TikTok", icon: "musical-notes", color: "#111111" },
  { id: "youtube", name: "YouTube", icon: "logo-youtube", color: "#FF0000" },
  { id: "snapchat", name: "Snapchat", icon: "logo-snapchat", color: "#FFFC00" },
  { id: "x", name: "X", icon: "logo-twitter", color: "#111111" },
  { id: "reddit", name: "Reddit", icon: "logo-reddit", color: "#FF4500" },
  { id: "facebook", name: "Facebook", icon: "logo-facebook", color: "#1877F2" },
  { id: "netflix", name: "Netflix", icon: "play-circle", color: "#E50914" },
];

export function createScreenTimeTracker() {
  let startedAt = null;
  let backgroundMs = 0;
  let backgroundStartedAt = null;

  return {
    start(now = Date.now()) {
      startedAt = now;
      backgroundMs = 0;
      backgroundStartedAt = null;
    },
    onBackground(now = Date.now()) {
      if (startedAt == null || backgroundStartedAt != null) return;
      backgroundStartedAt = now;
    },
    onForeground(now = Date.now()) {
      if (backgroundStartedAt == null) return;
      backgroundMs += Math.max(0, now - backgroundStartedAt);
      backgroundStartedAt = null;
    },
    getBackgroundMs(now = Date.now()) {
      const open = backgroundStartedAt ? Math.max(0, now - backgroundStartedAt) : 0;
      return backgroundMs + open;
    },
    getTotalMinutes(now = Date.now()) {
      return Math.max(0, Math.round(this.getBackgroundMs(now) / 60000));
    },
    get elapsedMs() {
      return startedAt == null ? 0 : Date.now() - startedAt;
    },
    get active() {
      return startedAt != null;
    },
  };
}

export function formatMinutes(totalMin) {
  if (totalMin < 60) return `${totalMin}m`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}
