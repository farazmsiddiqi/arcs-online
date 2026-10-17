import test from "node:test";
import assert from "node:assert/strict";
import {
  flightPoint,
  flightTiming,
  fleetVolleys,
  movementWaypoints,
  routePoint,
} from "../src/boardChoreography.js";
import { piecePoint } from "../src/pieceMotion.js";
import { actionChanges } from "../src/actionAnimations.js";
import { createGame, viewFor } from "../game/engine.js";
test("ship paths reach exact piece positions and rewind along the same curve", () => {
  for (const [a, b] of [
    [
      [12, 90],
      [1500, 600],
    ],
    [
      [1200, 700],
      [400, 30],
    ],
    [
      [10, 20],
      [10, 90],
    ],
  ]) {
    assert.deepEqual(flightPoint(a, b, 0), a);
    assert.deepEqual(flightPoint(a, b, 1), b);
    for (let n = 0; n <= 20; n++) {
      const p = flightPoint(a, b, n / 20),
        q = flightPoint(b, a, 1 - n / 20);
      p.forEach((v, i) => assert.ok(Math.abs(v - q[i]) < 1e-9));
    }
  }
});
test("flight timing staggers formations with a bounded lifetime and no early disappearance", () => {
  const a = [0, 0],
    b = [2500, 1700];
  const first = flightTiming(a, b, 0),
    last = flightTiming(a, b, 100);
  assert.ok(first.duration <= 1800);
  assert.equal(last.delay, 270);
  assert.equal(last.total, last.duration + last.delay + 80);
  assert.ok(last.total < 2200);
});
const battle = () => ({
  pieces: [
    { id: "a", owner: 0, type: "ship", system: "1-hex" },
    { id: "b", owner: 1, type: "ship", system: "1-hex" },
    { id: "c", owner: 1, type: "city", system: "1-hex" },
    { id: "unrelated", owner: 2, type: "ship", system: "1-hex" },
  ],
  lastBattle: {
    attacker: 0,
    defender: 1,
    system: "1-hex",
    dice: [
      { type: "assault", faces: ["hit"] },
      { type: "raid", faces: ["key"] },
    ],
  },
});
test("volleys originate from actual attackers and end at actual defending pieces", () => {
  const g = battle(),
    shots = fleetVolleys(g);
  assert.equal(shots.length, 4);
  for (const s of shots) {
    assert.deepEqual(s.from, piecePoint(g, g.pieces[0]));
    assert.ok(
      [g.pieces[1], g.pieces[2]].some(
        (p) => JSON.stringify(piecePoint(g, p)) === JSON.stringify(s.to),
      ),
    );
  }
  assert.deepEqual(
    fleetVolleys({ ...g, lastBattle: { ...g.lastBattle, dice: [] } }),
    [],
  );
  assert.deepEqual(fleetVolleys({ ...g, _replay: { direction: -1 } }), []);
  assert.deepEqual(fleetVolleys({ ...g, pieces: g.pieces.slice(1) }), []);
});
test("captured-piece transfers contain only public piece data, including returns", () => {
  const before = viewFor(createGame(["A", "B"], {}, 91), 0),
    after = structuredClone(before);
  after.revision++;
  after.players[0].trophies.push({
    id: "t1",
    type: "ship",
    owner: 1,
    privateSecret: "no",
  });
  const c = actionChanges(before, after).find((c) => c.kind === "trophies");
  assert.deepEqual(c.gained, [{ id: "t1", type: "ship", owner: 1 }]);
  assert.deepEqual(c.returned, []);
  const next = structuredClone(after);
  next.revision++;
  next.players[0].trophies = [];
  assert.deepEqual(
    actionChanges(after, next).find((c) => c.kind === "trophies").returned,
    c.gained,
  );
});

test("multi-stop fleets visit each drop-off and rewind through the same gates", () => {
  const pieces = [0, 1, 2].map((i) => ({
    id: `s${i}`,
    owner: 0,
    type: "ship",
    system: "1-hex",
  }));
  const events = [
    { movement: { from: "1-hex", to: "1-gate", ids: ["s0", "s1", "s2"] } },
    { movement: { from: "1-gate", to: "2-gate", ids: ["s1", "s2"] } },
    { movement: { from: "2-gate", to: "2-hex", ids: ["s2"] } },
  ];
  const afterPieces = pieces.map((p, i) => ({
    ...p,
    system: ["1-gate", "2-gate", "2-hex"][i],
  }));
  const via = movementWaypoints(
    pieces,
    { pieces: afterPieces },
    afterPieces[2],
    events,
  );
  assert.equal(via.length, 2);
  assert.equal(
    movementWaypoints(pieces, { pieces: afterPieces }, afterPieces[0], events)
      .length,
    0,
  );
  const reverse = movementWaypoints(
    afterPieces,
    { pieces },
    pieces[2],
    events,
    true,
  );
  assert.deepEqual(reverse, [...via].reverse());
  const points = [
    [0, 0],
    [100, 0],
    [100, 200],
  ];
  assert.deepEqual(routePoint(points, 0), points[0]);
  assert.deepEqual(routePoint(points, 1 / 3), points[1]);
  assert.deepEqual(routePoint(points, 1), points[2]);
  for (let i = 0; i <= 20; i++) {
    const a = routePoint(points, i / 20),
      b = routePoint([...points].reverse(), 1 - i / 20);
    a.forEach((v, j) => assert.ok(Math.abs(v - b[j]) < 1e-8));
  }
});
