import { useLayoutEffect, useRef } from "react";
import { flightCurve, routePoint } from "./boardChoreography.js";
export default function FleetFlight({ move: m, positions, color }) {
  const ship = useRef(null),
    trail = useRef(null),
    arrival = useRef(null);
  const points = [m.fromPoint, ...(m.via ?? []), m.toPoint],
    path =
      `M${points[0].join(" ")} ` +
      points
        .slice(1)
        .map((p, i) => `Q${flightCurve(points[i], p).join(" ")} ${p.join(" ")}`)
        .join(" ");
  useLayoutEffect(() => {
    let frame;
    const start = performance.now();
    const tick = (now) => {
      const raw = Math.max(
        0,
        Math.min(1, (now - start - m.delay) / m.duration),
      );
      const t = raw * raw * (3 - 2 * raw),
        point = routePoint(points, t);
      const next = routePoint(points, Math.min(1, t + 0.002));
      const angle =
        (Math.atan2(next[1] - point[1], next[0] - point[0]) * 180) / Math.PI;
      // Keep the physical piece upright at departure and landing.
      const bank = Math.sin(Math.PI * raw) * angle * 0.16;
      ship.current?.setAttribute(
        "transform",
        `translate(${point.join(" ")}) rotate(${bank}) scale(${1 + Math.sin(Math.PI * raw) * 0.12})`,
      );
      trail.current?.setAttribute("stroke-dasharray", `${t * 100} 100`);
      trail.current?.setAttribute(
        "opacity",
        String(Math.sin(Math.PI * raw) * 0.65),
      );
      arrival.current?.setAttribute(
        "opacity",
        String(Math.max(0, (raw - 0.78) / 0.22) * 0.7),
      );
      positions.current.set(m.id, { key: m.key, point });
      if (raw < 1) frame = requestAnimationFrame(tick);
    };
    tick(start);
    return () => {
      cancelAnimationFrame(frame);
      if (positions.current.get(m.id)?.key === m.key)
        positions.current.delete(m.id);
    };
  }, [m.key]);
  return (
    <g className="fleet-flight" pointerEvents="none" aria-hidden="true">
      <path
        ref={trail}
        d={path}
        pathLength="100"
        fill="none"
        stroke={color ?? "#b8eaff"}
        strokeWidth="6"
        strokeLinecap="round"
        opacity="0"
        className="fleet-wake"
      />
      <g
        ref={arrival}
        transform={`translate(${m.toPoint.join(" ")})`}
        opacity="0"
      >
        <ellipse
          rx="48"
          ry="24"
          fill="none"
          stroke={color ?? "#b8eaff"}
          strokeWidth="2"
        />
        <ellipse rx="30" ry="15" fill="#b7e4f31a" />
      </g>
      <g
        ref={ship}
        transform={`translate(${m.fromPoint.join(" ")})`}
        className="fleet-vessel"
      >
        <path
          className="fleet-engine-halo"
          d="M-23 0L-88 -9L-68 0L-88 9Z"
          fill="#78cef4"
        />
        <path
          className="fleet-engine-core"
          d="M-24 0L-57 -4L-49 0L-57 4Z"
          fill="#e9fbff"
        />
        <image
          href={`/assets/${["r", "y", "b", "w"][m.owner]}-ship${m.damaged ? "-damaged" : ""}.webp`}
          x="-31"
          y="-26.5"
          width="62"
          height="53"
        />
      </g>
    </g>
  );
}
