import test from "node:test";
import assert from "node:assert/strict";
import { frameCamera, boundedCamera } from "../src/cameraFraming.js";
import { CENTERS, slotCoords } from "../src/mapGeometry.js";
test("camera frames full fleets and distant building slots within bounds at every system", () => {
  for (const id of Object.keys(CENTERS)) {
    const pieces = Array.from({ length: 15 }, (_, i) => ({
      id: i,
      type: "ship",
      system: id,
    }));
    const c = frameCamera([id], CENTERS, slotCoords, pieces, true);
    assert.ok(c.z >= 1 && c.z <= 4);
    for (const [x, y] of [CENTERS[id], ...(slotCoords[id] ?? [])]) {
      assert.ok(x >= c.x - 1264 / c.z && x <= c.x + 1264 / c.z, id);
      assert.ok(y >= c.y - 888 / c.z && y <= c.y + 888 / c.z, id);
    }
  }
  assert.equal(frameCamera(["not-a-system"], CENTERS, slotCoords), null);
});
test("wide camera includes both ends of long routes; limits prevent empty space", () => {
  const c = frameCamera(["1-crescent", "4-crescent"], CENTERS, slotCoords);
  assert.ok(c.z < 2);
  assert.deepEqual(boundedCamera({ x: -100, y: 99999, z: 0.1 }), {
    x: 1264,
    y: 888,
    z: 1,
  });
});
