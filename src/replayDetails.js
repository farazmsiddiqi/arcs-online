import { actionChanges } from "./actionAnimations.js";
import { MAP, CARDS, ACTION_CARDS } from "../game/data.js";
const system = (id) =>
  `${MAP[id]?.cluster ?? ""} ${{ gate: "Gate", hex: "⬡", arrow: "▲", crescent: "☾" }[MAP[id]?.symbol] ?? id}`;
export function replayDetails(before, after) {
  if (!before || !after) return [];
  const changes = actionChanges(before, {
      ...after,
      _replay: { animate: true, direction: 1 },
    }),
    rows = [],
    groups = new Map();
  for (const c of changes) {
    const name = after.players[c.owner]?.name ?? "";
    if (["move", "build", "repair", "damage", "remove"].includes(c.kind)) {
      const key = [c.kind, c.owner, c.from, c.system, c.pieceType].join(":");
      const old = groups.get(key);
      if (old) old.count++;
      else groups.set(key, { ...c, count: 1 });
    } else if (c.kind === "resource")
      rows.push({
        kind: "resource",
        text: `${name}: ${c.delta > 0 ? "+" : ""}${c.delta} ${c.resource}`,
        resource: c.resource,
      });
    else if (c.kind === "influence")
      rows.push({
        kind: "influence",
        card: after.court[c.index]?.id,
        courtIndex: c.index,
        text: `${name}: ${c.delta > 0 ? "+" : ""}${c.delta} ${Math.abs(c.delta) === 1 ? "agent" : "agents"} on ${CARDS[after.court[c.index]?.id]?.name ?? after.court[c.index]?.id ?? "the Court"}`,
      });
    else if (c.kind === "play" && c.played?.faceup && c.played.card) {
      const card = ACTION_CARDS[c.played.card];
      rows.push({
        kind: "play",
        card: c.played.card,
        text: `${after.players[c.played.player]?.name ?? "Player"}: ${card ? `${card.suit} ${card.rank}` : "card played"}`,
      });
    } else if (c.kind === "cards") {
      for (const card of after.players[c.owner].cards.filter(
        (id) => !before.players[c.owner].cards.includes(id),
      ))
        rows.push({
          kind: "cards",
          card,
          text: `${name}: gained ${CARDS[card]?.name ?? card}`,
        });
    } else if (c.kind === "power")
      rows.push({
        kind: "power",
        text: `${name}: ${c.delta > 0 ? "+" : ""}${c.delta} Power`,
      });
    else if (["trophies", "captives"].includes(c.kind)) {
      if (c.gained?.length)
        rows.push({
          kind: c.kind,
          text: `${name}: ${c.gained.length} ${c.kind} gained`,
        });
      if (c.returned?.length)
        rows.push({
          kind: c.kind,
          text: `${name}: ${c.returned.length} ${c.kind} returned`,
        });
    }
  }
  for (const c of groups.values()) {
    const name = after.players[c.owner]?.name ?? "";
    rows.unshift({
      kind: c.kind,
      system: c.system,
      text:
        c.kind === "move"
          ? `${name}: ${c.count} ${c.count === 1 ? "ship" : "ships"} · ${system(c.from)} → ${system(c.system)}`
          : `${name}: ${c.count} ${c.pieceType ?? "pieces"} ${{ build: "built", repair: "repaired", damage: "damaged", remove: "removed" }[c.kind]} at ${system(c.system)}`,
    });
  }
  return rows;
}
