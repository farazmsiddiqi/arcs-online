import test from "node:test";
import assert from "node:assert/strict";
import {
  createGame,
  decision,
  transition,
  viewFor,
  control,
} from "../game/engine.js";
import {
  planMovement,
  applyMovementRoute,
  historyView,
  travelHistory,
} from "../server/history.js";
function fixture() {
  const s = createGame(
    ["A", "B", "C", "D"],
    { initiative: 0, setupId: "4SETUP01" },
    37,
  );
  s.phase = "turn";
  s.current = 0;
  s.pending = [{ type: "moveSelect", p: 0, system: "1-hex", cost: "pip" }];
  s.turn = {
    card: s.players[0].hand[0],
    suit: "mobilization",
    pips: 4,
    mode: "lead",
    prelude: false,
    acted: false,
    revealed: false,
    leadDeclared: false,
    taxed: [],
    built: [],
    used: [],
    weapons: false,
  };
  for (const p of s.pieces) {
    if (p.type === "ship") p.system = p.owner === 0 ? "1-hex" : "5-hex";
    if (p.owner === 0 && p.type === "starport") p.system = "1-hex";
  }
  const ids = s.pieces
    .filter((p) => p.owner === 0 && p.type === "ship")
    .slice(0, 3)
    .map((p) => p.id);
  return {
    s,
    ids,
    route: {
      ships: ids,
      stops: [
        { system: "1-gate", ships: ids },
        { system: "2-gate", ships: ids.slice(1) },
        { system: "2-hex", ships: ids.slice(2) },
      ],
    },
  };
}
test("route preview is read-only; one confirmed slingshot drops ships and costs one pip", () => {
  const { s, ids, route } = fixture(),
    saved = JSON.stringify(s),
    { preview } = planMovement(s, 0, route);
  assert.equal(JSON.stringify(s), saved);
  assert.equal(preview.canContinue, false);
  assert.equal(preview.steps.length, 3);
  const room = { game: s };
  applyMovementRoute(room, 0, { movementRoute: route });
  assert.equal(room.game.turn.pips, 3);
  assert.equal(room.game.revision, s.revision + 1);
  assert.deepEqual(
    ids.map((id) => room.game.pieces.find((p) => p.id === id).system),
    ["1-gate", "2-gate", "2-hex"],
  );
  assert.equal(room.history.steps.length, 1);
  assert.ok(historyView(room, 0).canUndo);
  travelHistory(room, 0, "undo");
  assert.deepEqual(room.game.pieces, s.pieces);
  assert.equal(room.game.turn.pips, 4);
  travelHistory(room, 0, "redo");
  assert.equal(room.game.turn.pips, 3);
  assert.equal(room.game.pieces.find((p) => p.id === ids[2]).system, "2-hex");
});
test("planned movement equals the ordinary choice sequence", () => {
  const { s, route } = fixture();
  let manual = transition(s, 0, { value: route.ships });
  for (const stop of route.stops) {
    const t = manual.pending[0];
    const c = decision(manual, 0).choices.find((c) => c.system === stop.system);
    manual = transition(manual, 0, { choice: c.id });
    if (t.type === "catapult")
      manual = transition(manual, 0, { value: stop.ships });
  }
  const { after } = planMovement(s, 0, route, true);
  assert.deepEqual(after, manual);
});
test("rival control before entry ends the route even if arriving fleet takes control", () => {
  const { s, ids, route } = fixture();
  s.pieces.find((p) => p.owner === 1 && p.type === "ship").system = "1-gate";
  const first = { ...route, stops: route.stops.slice(0, 1) };
  const { preview, after } = planMovement(s, 0, first);
  assert.equal(preview.canContinue, false);
  assert.equal(control(after, "1-gate"), 0);
  assert.throws(() => planMovement(s, 0, route), /move ends/);
  assert.equal(s.turn.pips, 4);
});
test("illegal adjacency, revisits, rival ships and picking dropped ships up reject atomically", () => {
  const { s, ids, route } = fixture();
  const room = { game: s };
  const saved = JSON.stringify(room);
  for (const bad of [
    { ...route, stops: [{ system: "4-hex", ships: ids }] },
    {
      ...route,
      stops: [
        ...route.stops.slice(0, 2),
        { system: "1-gate", ships: ids.slice(1) },
      ],
    },
    {
      ...route,
      ships: [s.pieces.find((p) => p.owner === 1 && p.type === "ship").id],
    },
    {
      ...route,
      stops: [...route.stops.slice(0, 2), { system: "2-hex", ships: ids }],
    },
  ]) {
    assert.throws(() => applyMovementRoute(room, 0, { movementRoute: bad }));
    assert.equal(JSON.stringify(room), saved);
  }
  assert.throws(() => planMovement(s, 1, route));
});
test("catapult can resume from a saved gate and end there; Sprinter Drives remains a separate decision", () => {
  const { s, ids, route } = fixture();
  const first = planMovement(s, 0, {
    ...route,
    stops: route.stops.slice(0, 1),
  }).after;
  assert.equal(first.pending[0].type, "catapult");
  const resumed = planMovement(
    first,
    0,
    { ships: ids, stops: route.stops.slice(1) },
    true,
  ).after;
  assert.equal(resumed.pieces.find((p) => p.id === ids[2]).system, "2-hex");
  assert.notEqual(
    planMovement(first, 0, { ships: ids, stops: [] }, true).after.pending[0]
      ?.type,
    "catapult",
  );
  s.players[0].cards.push("L03");
  assert.equal(
    planMovement(s, 0, route, true).after.pending[0].type,
    "sprinter",
  );
});
test("leader movement limits and Shaper origin rules remain enforced", () => {
  const { s, route, ids } = fixture();
  s.players[0].leader = "LEAD05";
  assert.throws(() => planMovement(s, 0, route), /valid set/);
  s.players[0].leader = "LEAD14";
  assert.equal(viewFor(s, 0).interaction.canCatapult, false);
  assert.throws(() => planMovement(s, 0, route), /move ends/);
  s.pending[0].system = "1-gate";
  for (const id of ids) s.pieces.find((p) => p.id === id).system = "1-gate";
  assert.equal(viewFor(s, 0).interaction.canCatapult, true);
  const { preview } = planMovement(s, 0, {
    ships: ids,
    stops: [{ system: "2-gate", ships: ids }],
  });
  assert.equal(preview.canContinue, true);
});

test("malformed stops fail as rule errors without touching the position", () => {
  const { s, route } = fixture();
  const before = JSON.stringify(s);
  for (const stop of [null, {}, { system: 42 }]) {
    assert.throws(
      () => planMovement(s, 0, { ...route, stops: [stop] }),
      /Choose a fleet and a route/,
    );
    assert.equal(JSON.stringify(s), before);
  }
});
