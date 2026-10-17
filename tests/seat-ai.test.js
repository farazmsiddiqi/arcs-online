import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { decision, transition, assertInvariants } from "../game/engine.js";
import { timeoutInput } from "../game/timeout-policy.js";
import { initClock, changeClock } from "../server/clock.js";
import {
  observedStyle,
  changeSeatAI,
  publicSeatAI,
  seatAIContext,
  chooseSeatAI,
  seatActor,
  aiMayPlay,
  commitSeatAI,
  createSeatAIWorker,
  bootstrapSeatAI,
} from "../server/seat-ai.js";
const fixtures = JSON.parse(
  gunzipSync(
    readFileSync(new URL("./fixtures/ux-states.json.gz", import.meta.url)),
  ),
);
function room(f = "card") {
  const game = structuredClone(fixtures[f].raw);
  const r = {
    revision: 1,
    game,
    seats: game.players.map((p) => ({ name: p.name })),
    options: { timer: { mode: "off" } },
  };
  initClock(r);
  return r;
}
const enable = (r, seat = seatActor(r)) => {
  changeSeatAI(r, 0, { seat, enabled: true }, { configured: true });
  return seat;
};
function harness(r, choose) {
  let stored = structuredClone(r),
    commits = 0;
  const worker = createSeatAIWorker({
    load: () => ({ id: "TEST", room: structuredClone(stored) }),
    save: (row) => {
      stored = structuredClone(row.room);
    },
    broadcast: () => {},
    persist: (row) => {
      stored = structuredClone(row.room);
      commits++;
    },
    choose,
  });
  return {
    worker,
    get room() {
      return stored;
    },
    get commits() {
      return commits;
    },
    mutate: (f) => f(stored),
  };
}
function deferred() {
  let resolve, reject;
  const promise = new Promise((a, b) => {
    resolve = a;
    reject = b;
  });
  return { resolve, reject, promise };
}
test("style learns only this human, retains chronology and excludes automated/history events", () => {
  const r = room(),
    p = seatActor(r),
    name = r.seats[p].name;
  r.game.log = [
    {
      text: `${name} moves 3 ships.`,
      movement: { owner: p, count: 3 },
      at: { chapter: 2, round: 4 },
    },
    { text: `${name} builds a city.`, automatic: true },
    { text: `${name} taxes a city.`, history: true },
    { text: "Another player builds a ship." },
  ];
  const s = observedStyle(r.game, p);
  assert.deepEqual(s.counts, { moves: 1 });
  assert.equal(s.typicalFleet, 3);
  assert.equal(s.examples[0].chapter, 2);
  assert.equal(s.examples[0].round, 4);
  assert.equal(s.observations, 1);
});
test("host/self authority, stale enable, missing key, immediate stop, no game mutation", () => {
  const r = room(),
    p = 1,
    before = structuredClone(r.game);
  assert.throws(
    () => changeSeatAI(r, 2, { seat: p, enabled: true }, { configured: true }),
    (e) => e.status === 403,
  );
  assert.throws(
    () => changeSeatAI(r, 0, { seat: p, enabled: true }, { configured: false }),
    (e) => e.status === 503,
  );
  assert.throws(
    () => changeSeatAI(r, 0, { seat: -1, enabled: true }, { configured: true }),
    (e) => e.status === 400,
  );
  enable(r, p);
  assert.deepEqual(r.game, before);
  assert.throws(
    () =>
      changeSeatAI(
        r,
        p,
        { seat: p, enabled: true, aiRevision: 0 },
        { configured: true },
      ),
    (e) => e.status === 409,
  );
  changeSeatAI(r, p, { seat: p, enabled: false, aiRevision: 0 });
  assert.equal(r.seatAI[p].enabled, false);
  assert.deepEqual(r.game, before);
});
test("seat context hides rival cards and secret decks; public controls omit examples", () => {
  const r = room(),
    p = enable(r),
    ctx = seatAIContext(r.game, p, r.seatAI[p].profile);
  for (let i = 0; i < r.game.players.length; i++)
    assert.equal(Array.isArray(ctx.table.players[i].hand), i === p);
  for (const key of ["rng", "deck", "courtDeck", "actionDeck"])
    assert.equal(ctx.table[key], undefined);
  assert.equal(publicSeatAI(r)[p].profile, undefined);
  assert.equal(publicSeatAI(r)[p].examples, undefined);
  assert.ok(ctx.rules.length);
  assert.ok(ctx.map.length);
  assert.ok(ctx.cards.length);
});
test("bootstrap is named, one-time, persisted and never reverses a later human takeover", () => {
  let r = room(),
    p = seatActor(r);
  const request = {
    name: r.seats[p].name.toUpperCase(),
    operation: "test-operation",
  };
  assert.equal(bootstrapSeatAI(r, request, { configured: true }), p);
  changeSeatAI(r, 0, { seat: p, enabled: false });
  r = JSON.parse(JSON.stringify(r));
  assert.equal(bootstrapSeatAI(r, request, { configured: true }), null);
  assert.equal(r.seatAI[p].enabled, false);
  assert.throws(() =>
    bootstrapSeatAI(
      r,
      { name: "unknown", operation: "new" },
      { configured: true },
    ),
  );
  assert.throws(() =>
    bootstrapSeatAI(
      r,
      { name: r.seats[p].name, operation: "" },
      { configured: true },
    ),
  );
});
test("model request is private, legal choices constrained, and engine rejects invalid output", async () => {
  const r = room(),
    p = enable(r),
    input = timeoutInput(r.game);
  let sent;
  const fetchImpl = async (url, options) => {
    sent = JSON.parse(options.body);
    return {
      ok: true,
      json: async () => ({
        output: [
          { content: [{ type: "output_text", text: JSON.stringify(input) }] },
        ],
      }),
    };
  };
  assert.deepEqual(
    await chooseSeatAI(r.game, p, r.seatAI[p].profile, {
      apiKey: "test",
      fetchImpl,
    }),
    input,
  );
  assert.equal(sent.store, false);
  assert.ok(sent.instructions.includes("not Arcy"));
  assert.equal(JSON.parse(sent.input).seat, p);
  await assert.rejects(() =>
    chooseSeatAI(r.game, p, r.seatAI[p].profile, {
      apiKey: "test",
      fetchImpl: async () => ({
        ok: true,
        json: async () => ({
          output: [
            { content: [{ type: "output_text", text: '{"choice":999999}' }] },
          ],
        }),
      }),
    }),
  );
});
test("commit marks AI events, cannot train on them, guards revision and respects pause", () => {
  const r = room(),
    p = enable(r),
    ticket = { seat: p, epoch: r.seatAI[p].epoch, revision: r.game.revision },
    before = structuredClone(r.game);
  assert.equal(
    commitSeatAI(r, { ...ticket, revision: -1 }, timeoutInput(r.game)),
    false,
  );
  assert.deepEqual(r.game, before);
  assert.equal(commitSeatAI(r, ticket, timeoutInput(r.game)), true);
  assert.equal(r.seatAI[p].decisions, 1);
  assert.equal(r.history.cursor, 0);
  assertInvariants(r.game);
  assert.ok(
    r.game.log
      .filter((e) => e.id > (before.log.at(-1)?.id ?? 0))
      .every((e) => e.automaticSource === "seat-ai"),
  );
  assert.deepEqual(
    observedStyle(r.game, p).counts,
    observedStyle(before, p).counts,
  );
});
test("worker runs only one request per room and stops at a human decision boundary", async () => {
  const r = room(),
    p = enable(r),
    d = deferred();
  let calls = 0;
  const h = harness(r, () => {
    calls++;
    return d.promise;
  });
  const pending = h.worker.tick("TEST");
  await h.worker.tick("TEST");
  assert.equal(calls, 1);
  d.resolve(timeoutInput(r.game));
  await pending;
  assert.equal(h.commits, 1);
  h.worker.close();
  const h2 = harness(r, async (game) => timeoutInput(game));
  let steps = 0;
  while (seatActor(h2.room) === p && steps++ < 80) await h2.worker.tick("TEST");
  assert.ok(steps < 80);
  assert.notEqual(seatActor(h2.room), p);
  const rev = h2.room.game.revision;
  await h2.worker.tick("TEST");
  assert.equal(h2.room.game.revision, rev);
  assertInvariants(h2.room.game);
  h2.worker.close();
});
test("in-flight reply cannot overwrite human takeover or a newer game state", async () => {
  for (const mutation of ["disable", "advance", "epoch"]) {
    const r = room(),
      p = enable(r),
      d = deferred(),
      h = harness(r, () => d.promise);
    const pending = h.worker.tick("TEST");
    h.mutate((x) => {
      if (mutation === "disable")
        changeSeatAI(x, 0, { seat: p, enabled: false });
      else if (mutation === "advance")
        x.game = transition(x.game, p, timeoutInput(x.game));
      else {
        changeSeatAI(x, 0, { seat: p, enabled: false });
        enable(x, p);
      }
    });
    const before = structuredClone(h.room.game);
    d.resolve(timeoutInput(r.game));
    await pending;
    assert.equal(h.commits, 0);
    assert.deepEqual(h.room.game, before);
    h.worker.close();
  }
});
test("failure pauses only the relevant AI, stale failures do not pause a newer decision", async () => {
  for (const stale of [false, true]) {
    const r = room(),
      p = enable(r),
      d = deferred(),
      h = harness(r, () => d.promise),
      pending = h.worker.tick("TEST");
    if (stale)
      h.mutate((x) => (x.game = transition(x.game, p, timeoutInput(x.game))));
    const before = structuredClone(h.room.game);
    d.reject(new Error("provider error"));
    await pending;
    assert.equal(h.room.seatAI[p].status, stale ? "waiting" : "error");
    assert.equal(h.commits, 0);
    assert.deepEqual(h.room.game, before);
    h.worker.close();
  }
});
test("shutdown cancels requests without post-shutdown writes; other-seat controls do not cancel", async () => {
  const r = room(),
    p = enable(r),
    d = deferred();
  let signal;
  const h = harness(r, (_g, _s, _p, o) => {
    signal = o.signal;
    return d.promise;
  });
  const pending = h.worker.tick("TEST");
  h.worker.cancel("TEST", (p + 1) % r.seats.length);
  assert.equal(signal.aborted, false);
  h.worker.close();
  assert.equal(signal.aborted, true);
  d.resolve(timeoutInput(r.game));
  await pending;
  assert.equal(h.commits, 0);
});
test("persisted thinking state recovers after restart; a manually paused timer prevents AI moves", async () => {
  const r = room(),
    p = enable(r);
  r.seatAI[p].status = "thinking";
  const h = harness(JSON.parse(JSON.stringify(r)), async (g) =>
    timeoutInput(g),
  );
  await h.worker.tick("TEST");
  assert.equal(h.commits, 1);
  h.worker.close();
  r.options.timer = { mode: "live", turn: 60, expiry: "auto" };
  delete r.clock;
  initClock(r);
  changeClock(r, 0, { operation: "pause" });
  assert.equal(aiMayPlay(r, p), false);
});
test("every recorded decision fixture accepts model output only through engine validation", async () => {
  let tested = 0;
  for (const fixture of Object.values(fixtures)) {
    if (!fixture.raw || fixture.raw.phase === "over") continue;
    const game = structuredClone(fixture.raw),
      p = game.pending[0]?.p ?? game.current,
      input = timeoutInput(game);
    if (!input) continue;
    const chosen = await chooseSeatAI(game, p, observedStyle(game, p), {
      apiKey: "test",
      fetchImpl: async () => ({
        ok: true,
        json: async () => ({
          output: [
            { content: [{ type: "output_text", text: JSON.stringify(input) }] },
          ],
        }),
      }),
    });
    assertInvariants(transition(game, p, chosen));
    tested++;
  }
  assert.ok(tested > 10);
});

test("repeated enable is idempotent while a decision is in flight", () => {
  const r = room(),
    p = enable(r);
  r.seatAI[p].status = "thinking";
  const before = structuredClone(r);
  changeSeatAI(r, 0, { seat: p, enabled: true }, { configured: true });
  assert.deepEqual(r, before);
});
