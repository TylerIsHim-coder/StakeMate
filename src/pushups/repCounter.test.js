import { createRepCounter, elbowAngleFromKeypoints, KP } from "./repCounter";

// Build a MoveNet-style 17-keypoint array, then override specific joints.
function makeKeypoints(overrides = {}) {
  const kp = Array.from({ length: 17 }, () => ({ x: 0, y: 0, score: 0 }));
  for (const [index, value] of Object.entries(overrides)) {
    kp[index] = { x: 0, y: 0, score: 0, ...value };
  }
  return kp;
}

describe("elbowAngleFromKeypoints", () => {
  test("reads a straight arm as ~180 degrees", () => {
    const kp = makeKeypoints({
      [KP.leftShoulder]: { x: 0, y: 0, score: 0.9 },
      [KP.leftElbow]: { x: 1, y: 0, score: 0.9 },
      [KP.leftWrist]: { x: 2, y: 0, score: 0.9 },
    });
    const { angle, confidence } = elbowAngleFromKeypoints(kp);
    expect(angle).toBeCloseTo(180);
    expect(confidence).toBeGreaterThan(0.3);
  });

  test("uses only the confident arm and ignores the low-confidence one", () => {
    const kp = makeKeypoints({
      // left arm present but below confidence threshold
      [KP.leftShoulder]: { x: 0, y: 0, score: 0.1 },
      [KP.leftElbow]: { x: 1, y: 0, score: 0.1 },
      [KP.leftWrist]: { x: 2, y: 0, score: 0.1 },
      // right arm bent to a clean 90 degrees, high confidence
      [KP.rightShoulder]: { x: 0, y: 0, score: 0.9 },
      [KP.rightElbow]: { x: 0, y: 1, score: 0.9 },
      [KP.rightWrist]: { x: 1, y: 1, score: 0.9 },
    });
    const { angle } = elbowAngleFromKeypoints(kp);
    expect(angle).toBeCloseTo(90);
  });

  test("averages both arms when both are confident", () => {
    const kp = makeKeypoints({
      [KP.leftShoulder]: { x: 0, y: 0, score: 0.9 },
      [KP.leftElbow]: { x: 1, y: 0, score: 0.9 },
      [KP.leftWrist]: { x: 2, y: 0, score: 0.9 }, // 180
      [KP.rightShoulder]: { x: 0, y: 0, score: 0.9 },
      [KP.rightElbow]: { x: 0, y: 1, score: 0.9 },
      [KP.rightWrist]: { x: 1, y: 1, score: 0.9 }, // 90
    });
    const { angle } = elbowAngleFromKeypoints(kp);
    expect(angle).toBeCloseTo(135);
  });

  test("returns NaN / zero confidence when no arm is confident", () => {
    const { angle, confidence } = elbowAngleFromKeypoints(makeKeypoints());
    expect(angle).toBeNaN();
    expect(confidence).toBe(0);
  });
});

describe("createRepCounter", () => {
  const conf = 1;
  let t;
  beforeEach(() => {
    t = 0;
  });
  // advance the clock well past the min rep interval each frame
  const tick = () => (t += 1000);

  test("counts one rep on a full down-then-up cycle", () => {
    const c = createRepCounter();
    c.feed(170, conf, tick()); // up, no change
    c.feed(80, conf, tick()); // down
    c.feed(170, conf, tick()); // back up -> rep
    expect(c.count).toBe(1);
  });

  test("does not count a descent with no return (half rep)", () => {
    const c = createRepCounter();
    c.feed(170, conf, tick());
    c.feed(80, conf, tick());
    expect(c.count).toBe(0);
  });

  test("does not count while staying up", () => {
    const c = createRepCounter();
    c.feed(170, conf, tick());
    c.feed(160, conf, tick());
    c.feed(175, conf, tick());
    expect(c.count).toBe(0);
  });

  test("counts two reps over two cycles", () => {
    const c = createRepCounter();
    for (const a of [170, 80, 170, 80, 170]) c.feed(a, conf, tick());
    expect(c.count).toBe(2);
  });

  test("does not double count from jitter near the bottom", () => {
    const c = createRepCounter();
    c.feed(170, conf, tick()); // up
    c.feed(80, conf, tick()); // down
    c.feed(90, conf, tick()); // still down (never exceeded up threshold)
    c.feed(82, conf, tick()); // still down
    c.feed(170, conf, tick()); // up -> exactly one rep
    expect(c.count).toBe(1);
  });

  test("ignores low-confidence frames", () => {
    const c = createRepCounter();
    c.feed(80, 0.1, tick()); // would-be down, but ignored
    c.feed(170, conf, tick()); // up, but we never registered a down
    expect(c.count).toBe(0);
  });

  test("enforces a minimum interval between counted reps", () => {
    const c = createRepCounter({ minRepIntervalMs: 300 });
    // rep 1 at t=200
    c.feed(170, conf, 100);
    c.feed(80, conf, 150);
    c.feed(170, conf, 200); // rep -> count 1
    // a too-fast second cycle finishing 200ms later is rejected
    c.feed(80, conf, 300);
    c.feed(170, conf, 400); // only 200ms after last rep -> not counted
    expect(c.count).toBe(1);
    // a properly-spaced cycle counts
    c.feed(80, conf, 800);
    c.feed(170, conf, 900); // 700ms after last rep -> counted
    expect(c.count).toBe(2);
  });

  test("update() drives the counter straight from keypoints", () => {
    const c = createRepCounter();
    const straight = makeKeypoints({
      [KP.leftShoulder]: { x: 0, y: 0, score: 0.9 },
      [KP.leftElbow]: { x: 1, y: 0, score: 0.9 },
      [KP.leftWrist]: { x: 2, y: 0, score: 0.9 }, // 180 -> up
    });
    const bent = makeKeypoints({
      [KP.leftShoulder]: { x: 0, y: 0, score: 0.9 },
      [KP.leftElbow]: { x: 0, y: 1, score: 0.9 },
      [KP.leftWrist]: { x: 1, y: 1, score: 0.9 }, // 90 -> down
    });
    c.update(straight, tick());
    c.update(bent, tick());
    c.update(straight, tick());
    expect(c.count).toBe(1);
  });

  test("reset() clears the count and phase", () => {
    const c = createRepCounter();
    for (const a of [170, 80, 170]) c.feed(a, conf, tick());
    expect(c.count).toBe(1);
    c.reset();
    expect(c.count).toBe(0);
    expect(c.phase).toBe("UP");
  });
});
