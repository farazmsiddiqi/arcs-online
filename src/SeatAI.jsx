import "./seat-ai.css";
import { Users } from "lucide-react";
export function SeatAIControl({ room, seat, busy, onChange }) {
  const ai = room.seatAI?.[seat],
    name = room.seats[seat].name,
    allowed = room.host || room.me === seat;
  return (
    <section
      className={`seat-ai-control ${ai?.enabled ? "enabled" : ""}`}
      aria-label={`${name} AI control`}
    >
      <div>
        <strong>{ai?.enabled ? `${name} AI` : "Player substitute"}</strong>
        <span>
          {ai?.enabled
            ? ai.status === "thinking"
              ? "Considering a move…"
              : ai.status === "error"
                ? "Needs attention"
                : "Ready for their next decision"
            : "Human control"}
        </span>
      </div>
      <p>
        {ai?.observations
          ? `Style guide: ${ai.observations} observed human actions. `
          : "Uses this player’s recorded turns as a style guide. "}
        An approximation, not an exact replica. Stays on until you take control.
      </p>
      {ai?.message && <p role="status">{ai.message}</p>}
      {allowed && (
        <div className="seat-ai-buttons">
          {ai?.enabled ? (
            <>
              <button disabled={busy} onClick={() => onChange(seat, false)}>
                {room.me === seat
                  ? "Take control"
                  : `Return ${name} to human control`}
              </button>
              {ai.status === "error" && (
                <button
                  disabled={busy || !room.seatAIAvailable}
                  onClick={() => onChange(seat, true)}
                >
                  Retry AI
                </button>
              )}
            </>
          ) : (
            <button
              disabled={
                busy || !room.seatAIAvailable || room.game?.phase === "over"
              }
              onClick={() => onChange(seat, true)}
            >
              Let {name} AI take over
            </button>
          )}
        </div>
      )}
      {!room.seatAIAvailable && allowed && (
        <small>Player AI requires the server OpenAI API key.</small>
      )}
    </section>
  );
}
export function SeatAIPlayersButton({ room, onOpen }) {
  const seats = Object.entries(room?.seatAI ?? {}).filter(([, a]) => a.enabled);
  const label = seats
    .map(
      ([i, a]) =>
        `${room.seats[i].name} AI · ${a.status === "thinking" ? "thinking" : a.status === "error" ? "paused" : "ready"}`,
    )
    .join(" / ");
  return (
    <button
      className={seats.length ? "seat-ai-players active" : "seat-ai-players"}
      aria-label="Players"
      onClick={onOpen}
      title={label || "View players and AI controls"}
    >
      <Users size={16} />
      <span>Players</span>
      {seats.length > 0 && (
        <span className="seat-ai-badge" aria-label={label}>
          ✦ AI {seats.length}
        </span>
      )}
    </button>
  );
}
