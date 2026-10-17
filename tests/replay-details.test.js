import test from "node:test";
import assert from "node:assert/strict";
import { createGame, viewFor } from "../game/engine.js";
import { CARDS, ACTION_CARDS } from "../game/data.js";
import { replayDetails } from "../src/replayDetails.js";
test("replay explains fleet, resource and influence changes with public names", () => {
  const before = viewFor(createGame(["Nova", "Orion"], {}, 12), -1),
    after = structuredClone(before);
  const ship = after.pieces.find((p) => p.type === "ship" && p.owner === 0);
  ship.system = ship.system === "1-gate" ? "2-gate" : "1-gate";
  after.players[0].resources.push("fuel");
  after.court[0].agents[0]++;
  after.players[0].power += 3;
  after.players[0].hand = 7;
  const rows = replayDetails(before, after);
  assert.ok(rows.some((r) => r.kind === "move" && r.text.includes("1 ship ·")));
  assert.ok(
    rows.some((r) => r.kind === "resource" && r.text === "Nova: +1 fuel"),
  );
  assert.ok(
    rows.some(
      (r) =>
        r.kind === "influence" &&
        r.text.includes(CARDS[after.court[0].id].name),
    ),
  );
  assert.ok(
    rows.some((r) => r.kind === "power" && r.text === "Nova: +3 Power"),
  );
  assert.ok(!JSON.stringify(rows).includes("hand"));
  assert.deepEqual(replayDetails(null, after), []);
  assert.deepEqual(replayDetails(before, before), []);
});

import { replayActionIndex } from "../src/replayModel.js";
test("rewind highlights and repeats the action being undone", () => {
  assert.equal(replayActionIndex(4, { animate: true, direction: -1 }), 5);
  assert.equal(replayActionIndex(4, { animate: false, direction: -1 }), 4);
  assert.equal(replayActionIndex(4, { animate: true, direction: 1 }), 4);
  assert.equal(replayActionIndex(-1), -1);
});

test("replay card artwork includes public plays and acquired cards, never face-down identities", () => {
  const before = viewFor(createGame(["Nova", "Orion"], {}, 12), -1);
  const after = structuredClone(before);
  const id = Object.keys(ACTION_CARDS)[0];
  after.played.push({ player: 0, faceup: true, card: id });
  const faceup = replayDetails(before, after).find((d) => d.kind === "play");
  assert.equal(faceup.card, id);
  after.played[0].faceup = false;
  assert.ok(!replayDetails(before, after).some((d) => d.card === id));
  after.players[0].cards.push(before.court[0].id);
  assert.equal(
    replayDetails(before, after).find((d) => d.kind === "cards").card,
    before.court[0].id,
  );
});
