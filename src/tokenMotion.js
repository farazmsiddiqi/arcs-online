import { piecePoint } from "./pieceMotion.js";
import { cardImage } from "./Cards.jsx";
// Decorative transfers are anchored to actual rendered pieces and player areas.
// They never intercept clicks, alter state, or expose private card identities.
export function tokenMotion(changes, events, game, scope, before) {
  if (!scope || matchMedia("(prefers-reduced-motion: reduce)").matches)
    return () => {};
  const scopeRoot = scope.closest("[data-animation-scope]") ?? scope;
  const all = (selector) =>
    [...scope.querySelectorAll(selector)].filter(
      (el) => el.closest("[data-animation-scope]") === scopeRoot,
    );
  const point = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return r.width && r.height ? [r.x + r.width / 2, r.y + r.height / 2] : null;
  };
  const player = (owner) => {
    const els = all(`[data-player-area="${owner}"]`);
    return (
      els.find((el) => {
        const r = el.getBoundingClientRect();
        return (
          !el.classList.contains("round-seat") &&
          r.bottom > 0 &&
          r.y < innerHeight
        );
      }) ?? els[0]
    );
  };
  const tasks = [];
  const tax = events
    .filter((e) => e.animation?.kind === "tax")
    .map((e) => e.animation);
  for (const e of tax)
    if (e.resource && e.gained !== false && e.gained !== 0)
      tasks.push({
        from:
          all(`[data-piece="${e.piece}"]`)[0] ??
          all(`[data-system="${e.system}"]`)[0],
        to: player(e.owner),
        src: `/assets/${e.resource}.webp`,
        count: Math.max(1, Number(e.gained) || 1),
        reverse: game._replay?.direction < 0,
      });
  for (const c of changes) {
    if (
      c.kind === "play" &&
      c.cardMove &&
      c.played &&
      (c.returning || !game._replay || game._replay.direction > 0)
    ) {
      const seat = c.played.player;
      tasks.push({
        from: player(seat),
        to: all(`.round-seat[data-player-area="${seat}"]`)[0],
        src:
          c.played.faceup && c.played.card
            ? cardImage(c.played.card)
            : "/assets/card-back.webp",
        card: true,
        reverse: !!c.returning,
      });
    }

    if (
      c.kind === "resource" &&
      !tax.some((t) => t.owner === c.owner && t.resource === c.resource)
    )
      tasks.push({
        from:
          c.delta > 0
            ? all(`[data-supply-resource="${c.resource}"]`)[0]
            : player(c.owner),
        to:
          c.delta > 0
            ? player(c.owner)
            : all(`[data-supply-resource="${c.resource}"]`)[0],
        src: `/assets/${c.resource}.webp`,
        count: Math.abs(c.delta),
      });
    if (c.kind === "influence")
      tasks.push({
        from: player(c.owner),
        to: all(`[data-court-slot="${c.index}"]`)[0],
        src: `/assets/${["r", "y", "b", "w"][c.owner]}-agent.webp`,
        reverse: c.delta < 0,
        count: Math.abs(c.delta),
      });
  }
  for (const c of changes.filter((c) =>
    ["trophies", "captives"].includes(c.kind),
  )) {
    for (const p of c.gained ?? []) {
      const old = before?.pieces.find((x) => x.id === p.id);
      const board = all("svg.physical-board")[0];
      const matrix = board?.getScreenCTM();
      const origin =
        old && matrix
          ? new DOMPoint(...piecePoint(before, old)).matrixTransform(matrix)
          : null;
      tasks.push({
        from: player(p.owner),
        fromPoint: origin ? [origin.x, origin.y] : null,
        to:
          all(`[data-captured-area="${c.owner}-${c.kind}"]`)[0] ??
          player(c.owner),
        src: `/assets/${["r", "y", "b", "w"][p.owner]}-${p.type}.webp`,
        delay: old ? 450 : 0,
      });
    }
    for (const p of c.returned ?? [])
      tasks.push({
        from:
          all(`[data-captured-area="${c.owner}-${c.kind}"]`)[0] ??
          player(c.owner),
        to: player(p.owner),
        src: `/assets/${["r", "y", "b", "w"][p.owner]}-${p.type}.webp`,
      });
  }
  for (const e of events)
    if (e.animation?.kind === "secure")
      tasks.push({
        from: all(`[data-court-slot="${e.animation.index}"]`)[0],
        to: player(e.animation.owner),
        src: cardImage(e.animation.card),
        card: true,
        reverse: game._replay?.direction < 0,
      });
  const cleanup = [];
  for (const task of tasks
    .flatMap((t) =>
      Array.from({ length: Math.min(3, t.count ?? 1) }, (_, i) => ({
        ...t,
        delay: (t.delay ?? 0) + i * 90,
      })),
    )
    .slice(0, 18)) {
    let from = task.fromPoint ?? point(task.from),
      to = point(task.to);
    if (!from || !to) continue;
    if (task.reverse) [from, to] = [to, from];
    const img = document.createElement("img");
    img.src = task.src;
    img.alt = "";
    img.className = `table-token-flight ${task.card ? "card-transfer" : ""}`;
    img.setAttribute("aria-hidden", "true");
    img.style.zIndex = game._replay ? "10050" : "40";
    document.body.appendChild(img);
    const transform = (p, scale, rotate) =>
      `translate(${p[0]}px,${p[1]}px) translate(-50%,-50%) scale(${scale}) rotate(${rotate}deg)`;
    const distance = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const frames = Array.from({ length: 33 }, (_, i) => {
      const t = i / 32,
        k = t * t * (3 - 2 * t),
        arc = Math.sin(Math.PI * t) * Math.min(95, distance * 0.18);
      return {
        transform: transform(
          [
            from[0] + (to[0] - from[0]) * k,
            from[1] + (to[1] - from[1]) * k - arc,
          ],
          0.7 + Math.sin(Math.PI * t) * 0.35,
          Math.sin(Math.PI * t) * (task.card ? -7 : 12),
        ),
        opacity: Math.min(1, t * 10, (1 - t) * 9),
        offset: t,
      };
    });
    const animation = img.animate(frames, {
      duration: Math.min(1400, 850 + distance * 0.4),
      delay: task.delay ?? 0,
      fill: "both",
      easing: "linear",
    });
    const landing = task.to.animate?.(
      [
        { filter: "brightness(1)" },
        { filter: "brightness(1.35)", offset: 0.55 },
        { filter: "brightness(1)" },
      ],
      {
        duration: 500,
        delay: (task.delay ?? 0) + Math.min(1400, 850 + distance * 0.4) - 200,
      },
    );
    const remove = () => {
      animation.cancel();
      img.remove();
    };
    animation.onfinish = remove;
    cleanup.push(() => {
      remove();
      landing?.cancel();
    });
  }
  return () => cleanup.forEach((fn) => fn());
}
