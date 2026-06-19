import { createScreenTimeTracker, formatMinutes } from "./screenTimeEngine";

test("tracker accumulates background time as screen time minutes", () => {
  const tracker = createScreenTimeTracker();
  tracker.start(0);
  tracker.onBackground(0);
  tracker.onForeground(120000);
  expect(tracker.getTotalMinutes(120000)).toBe(2);
});

test("tracker ignores time before start", () => {
  const tracker = createScreenTimeTracker();
  tracker.onBackground(0);
  tracker.start(1000);
  expect(tracker.getTotalMinutes(5000)).toBe(0);
});

test("formatMinutes renders hours and minutes", () => {
  expect(formatMinutes(45)).toBe("45m");
  expect(formatMinutes(90)).toBe("1h 30m");
});
