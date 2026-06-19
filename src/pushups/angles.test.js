import { angleAtJoint } from "./angles";

test("a right angle measures 90 degrees", () => {
  expect(angleAtJoint({ x: 0, y: 1 }, { x: 0, y: 0 }, { x: 1, y: 0 })).toBeCloseTo(90);
});

test("a straight line through the vertex measures 180 degrees", () => {
  expect(angleAtJoint({ x: -1, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 })).toBeCloseTo(180);
});

test("a 45 degree opening measures 45 degrees", () => {
  expect(angleAtJoint({ x: 1, y: 1 }, { x: 0, y: 0 }, { x: 1, y: 0 })).toBeCloseTo(45);
});

test("a zero-length arm (degenerate point) returns NaN", () => {
  expect(angleAtJoint({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 })).toBeNaN();
});
