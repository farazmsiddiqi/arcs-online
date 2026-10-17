import { piecePoint } from "./pieceMotion.js";
export function flightTiming(a, b, index = 0, via = []) {
  const points = [a, ...via, b];
  const distance = points
    .slice(1)
    .reduce(
      (sum, p, i) => sum + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]),
      0,
    );
  const duration = Math.min(via.length ? 3000 : 1800, 1050 + distance * 0.3);
  const delay = Math.min(index, 6) * 45;
  return { duration, delay, total: duration + delay + 80 };
}
export function flightCurve(a, b) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    distance = Math.hypot(dx, dy) || 1;
  // Use the same bend for both directions, so replay retraces the route.
  const sign = a[0] === b[0] ? (a[1] < b[1] ? 1 : -1) : a[0] < b[0] ? 1 : -1;
  const bend = Math.min(100, distance * 0.16) * sign;
  return [
    (a[0] + b[0]) / 2 - (dy / distance) * bend,
    (a[1] + b[1]) / 2 + (dx / distance) * bend,
  ];
}
export function flightPoint(a, b, t) {
  const c = flightCurve(a, b),
    u = 1 - t;
  return [
    u * u * a[0] + 2 * u * t * c[0] + t * t * b[0],
    u * u * a[1] + 2 * u * t * c[1] + t * t * b[1],
  ];
}
export function fleetVolleys(game) {
  if (game._replay?.direction < 0) return [];
  const b = game.lastBattle;
  if (!b?.dice?.length) return [];
  const attackers = game.pieces.filter(
    (p) => p.system === b.system && p.owner === b.attacker && p.type === "ship",
  );
  const targets = game.pieces.filter(
    (p) => p.system === b.system && p.owner === b.defender,
  );
  if (!attackers.length || !targets.length) return [];
  return Array.from({ length: Math.min(12, b.dice.length * 2) }, (_, i) => {
    const from = piecePoint(game, attackers[i % attackers.length]);
    const to = piecePoint(game, targets[i % targets.length]);
    const control = [
      (from[0] + to[0]) / 2,
      (from[1] + to[1]) / 2 - 85 - (i % 3) * 20,
    ];
    return {
      from,
      to,
      path: `M${from.join(" ")} Q${control.join(" ")} ${to.join(" ")}`,
      delay: i * 85,
    };
  });
}

export function movementWaypoints(
  beforePieces,
  after,
  piece,
  events,
  reverse = false,
) {
  const legs = events
    .filter((e) => e.movement?.ids?.includes(piece.id))
    .map((e) => e.movement);
  if (reverse) legs.reverse();
  if (legs.length < 2) return [];
  const pieces = beforePieces.map((p) => ({ ...p })),
    points = [];
  for (const leg of legs) {
    for (const p of pieces)
      if (leg.ids.includes(p.id)) p.system = reverse ? leg.from : leg.to;
    const moving = pieces.find((p) => p.id === piece.id);
    if (moving) points.push(piecePoint({ pieces }, moving));
  }
  return points.slice(0, -1);
}
export function routePoint(points, t) {
  const lengths = points
    .slice(1)
    .map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]));
  const total = lengths.reduce((a, b) => a + b, 0) || 1;
  let remaining = Math.max(0, Math.min(1, t)) * total;
  for (let i = 0; i < lengths.length; i++) {
    if (remaining <= lengths[i] || i === lengths.length - 1)
      return flightPoint(
        points[i],
        points[i + 1],
        lengths[i] ? Math.min(1, remaining / lengths[i]) : 1,
      );
    remaining -= lengths[i];
  }
  return points[0];
}
