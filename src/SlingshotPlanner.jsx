import { useEffect, useRef, useState } from "react";
import { TurnStages, HistoryControls } from "./TurnFlow.jsx";
import { MAP } from "../game/data.js";
import "./slingshot.css";
const label = (id) =>
  `${MAP[id]?.cluster ?? ""} ${{ gate: "Gate", arrow: "▲", crescent: "☾", hex: "⬡" }[MAP[id]?.symbol] ?? id}`;
export function useSlingshot({ game, selected, request, roomId }) {
  const eligible =
    game.decision?.actor === game.me &&
    ["moveSelect", "moveTo", "catapult"].includes(game.interaction?.kind) &&
    (game.interaction.canCatapult || game.interaction.kind === "catapult");
  const ships =
    game.interaction?.kind === "moveSelect"
      ? selected
      : (game.interaction?.ids ?? []);
  const identity = JSON.stringify([roomId, game.revision, ships]);
  const [draft, setDraft] = useState(null),
    [response, setResponse] = useState(null),
    [fallback, setFallback] = useState(null);
  const req = useRef(request);
  req.current = request;
  const active = eligible && fallback !== `${roomId}:${game.revision}`;
  const local =
    draft?.identity === identity
      ? draft
      : { identity, stops: [], carry: ships };
  const signature = JSON.stringify([identity, local.stops]);
  useEffect(() => {
    if (!active || !ships.length) return;
    let alive = true;
    const timer = setTimeout(() => {
      req
        .current(`/api/rooms/${roomId}/movement-preview`, "POST", {
          revision: game.revision,
          movementRoute: { ships, stops: local.stops },
        })
        .then((data) => {
          if (alive) setResponse({ signature, data });
        })
        .catch((e) => {
          if (alive) setResponse({ signature, error: e.message });
        });
    }, 80);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [signature, active]);
  const ready = response?.signature === signature;
  const preview = ready ? response.data : null;
  const update = (next) => setDraft({ identity, ...next });
  const add = (system) => {
    if (!preview?.destinations.includes(system) || !local.carry.length) return;
    update({
      stops: [...local.stops, { system, ships: [...local.carry] }],
      carry: local.carry,
    });
  };
  const keep = (index, ids) => {
    let stops = local.stops.map((s) => ({ ...s, ships: [...s.ships] }));
    for (let i = index + 1; i < stops.length; i++)
      stops[i].ships = stops[i].ships.filter((id) => ids.includes(id));
    const empty = stops.findIndex((s) => !s.ships.length);
    if (empty >= 0) stops = stops.slice(0, empty);
    update({
      stops,
      carry: ids.filter((id) => (stops.at(-1)?.ships ?? ships).includes(id)),
    });
  };
  return {
    active,
    ships,
    stops: local.stops,
    carry: local.carry,
    preview,
    loading: active && ships.length > 0 && !ready,
    error: ready ? response.error : null,
    origin: game.interaction?.origin,
    add,
    keep,
    trim: (index) =>
      update({
        stops: local.stops.slice(0, index),
        carry: local.stops[index - 1]?.ships ?? ships,
      }),
    fallback: () => setFallback(`${roomId}:${game.revision}`),
    input: { movementRoute: { ships, stops: local.stops } },
  };
}
function Fleet({ ids, selected, game, onToggle, disabled, label: aria }) {
  return (
    <div className="route-fleet" role="group" aria-label={aria}>
      {ids.map((id) => {
        const p = game.pieces.find((p) => p.id === id);
        return (
          <button
            key={id}
            type="button"
            disabled={disabled}
            aria-pressed={selected.includes(id)}
            aria-label={`${p?.damaged ? "Damaged" : "Fresh"} ship ${id}: ${selected.includes(id) ? "continues" : "stays"}`}
            onClick={() =>
              onToggle(
                selected.includes(id)
                  ? selected.filter((x) => x !== id)
                  : [...selected, id],
              )
            }
          >
            <img
              src={`/assets/${["r", "y", "b", "w"][p?.owner ?? 0]}-ship${p?.damaged ? "-damaged" : ""}.webp`}
              alt=""
            />
            <span>{selected.includes(id) ? "→" : "↓"}</span>
          </button>
        );
      })}
    </div>
  );
}
export default function SlingshotPlanner({
  plan,
  game,
  room,
  busy,
  onAction,
  onHistory,
  setSelected,
  error,
}) {
  const blocked = busy || room.clock?.blocked,
    originIds = game.decision.form?.options?.map((p) => p.id) ?? plan.ships;
  return (
    <section className="slingshot-planner" aria-label="Slingshot route planner">
      <span className="eyebrow">FLEET MOVEMENT · CATAPULT</span>
      <h2>Plot your slingshot</h2>
      <TurnStages game={game} />
      <HistoryControls
        history={room.history}
        onHistory={onHistory}
        busy={blocked}
      />
      <p className="route-instruction">
        Click your destination on the map. Add gates to extend the route. Tap
        ships at a stop to leave them there; the rest continue.
      </p>
      <ol className="route-itinerary">
        <li>
          <span className="route-node">○</span>
          <div>
            <strong>
              {label(plan.origin)} <small>Departure</small>
            </strong>
            {game.interaction.kind === "moveSelect" ? (
              <Fleet
                ids={originIds}
                selected={plan.ships}
                game={game}
                disabled={blocked}
                onToggle={setSelected}
                label="Ships departing"
              />
            ) : (
              <span>{plan.ships.length} ships in transit</span>
            )}
            {game.interaction.kind === "catapult" && (
              <Fleet
                ids={plan.ships}
                selected={plan.stops[0]?.ships ?? plan.carry}
                game={game}
                disabled={blocked}
                onToggle={(ids) => plan.keep(-1, ids)}
                label="Ships continuing from this gate"
              />
            )}
          </div>
        </li>
        {plan.stops.map((stop, i) => {
          const next = plan.stops[i + 1],
            keep = next?.ships ?? plan.carry,
            last = i === plan.stops.length - 1,
            continuable = !!next || plan.preview?.canContinue;
          return (
            <li key={`${i}-${stop.system}`}>
              <span className="route-node">{i + 1}</span>
              <div>
                <strong>
                  {label(stop.system)}
                  <small>{stop.ships.length} arriving</small>
                </strong>
                {continuable ? (
                  <>
                    <Fleet
                      ids={stop.ships}
                      selected={keep}
                      game={game}
                      disabled={blocked}
                      onToggle={(ids) => plan.keep(i, ids)}
                      label={`Continue or drop ships at ${label(stop.system)}`}
                    />
                    <small className="route-counts">
                      {stop.ships.length - keep.length} stay · {keep.length}{" "}
                      continue{last ? " if you add a stop" : ""}
                    </small>
                  </>
                ) : (
                  <small className="route-counts">
                    {stop.ships.length}{" "}
                    {stop.ships.length === 1 ? "ship stays" : "ships stay"} here
                    · end of route
                  </small>
                )}
              </div>
              <button
                className="route-remove"
                disabled={blocked}
                onClick={() => plan.trim(i)}
                aria-label={`Remove ${label(stop.system)} and later stops`}
              >
                ×
              </button>
            </li>
          );
        })}
      </ol>
      {!plan.stops.length && (
        <p className="route-empty">
          Select a glowing system to add the first stop.
        </p>
      )}
      {plan.loading && <p role="status">Checking route…</p>}
      {(plan.error || error) && (
        <p role="alert" className="error">
          {plan.error || error}
        </p>
      )}
      {!plan.loading && plan.preview && (
        <div className="route-destinations" aria-label="Next destinations">
          {plan.preview.destinations.map((id) => (
            <button
              disabled={blocked || !plan.carry.length}
              key={id}
              onClick={() => plan.add(id)}
            >
              ＋ {label(id)}
            </button>
          ))}
        </div>
      )}
      <p className="route-cost">
        {game.interaction.kind === "catapult"
          ? "Already paid for this move."
          : "One move cost for the whole route."}{" "}
        Nothing moves until you confirm. On confirmation, all ships at the final
        stop stay there.
      </p>
      <div className="route-footer">
        <button
          className="primary"
          disabled={
            blocked ||
            plan.loading ||
            !!plan.error ||
            !plan.preview ||
            (!plan.stops.length && game.interaction.kind !== "catapult")
          }
          onClick={() => onAction(plan.input)}
        >
          {plan.stops.length
            ? `Move fleet · ${plan.stops.length} ${plan.stops.length === 1 ? "stop" : "stops"}`
            : "Finish here"}
        </button>
        <button
          disabled={blocked || !plan.stops.length}
          onClick={() => plan.trim(0)}
        >
          Clear route
        </button>
        <button disabled={blocked} onClick={plan.fallback}>
          Individual steps
        </button>
      </div>
    </section>
  );
}
