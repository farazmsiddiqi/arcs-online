# On-board actions and camera

Full-screen cinematic scenes and their preference have been removed. Actions stay on the physical board and player areas, with no modal, skip button, paused input, or extra clicks. Existing sound mute/volume and reduced-motion preferences still apply.

Ships follow curved routes between their exact piece positions, with staggered departures, engine plumes, fading wakes and landing rings. Motion updates SVG transforms without per-frame React renders. A new move interrupts from the visible in-flight position. Read-only replay retraces routes. Pointer-anchored trackpad zoom remains immediate and manual input takes priority over camera tours.

Battle volleys originate at actual attacking ships and target actual defending pieces; zero-dice and reverse-replay steps do not invent volleys. Recorded damage/destruction produces localized impacts, shockwaves, afterglow, debris and building embers. Construction adds cranes and fabrication effects; repairs use restoration light and energy tethers. Tax beams stay at the taxed location, while real gained resources travel to the receiving player's area. Empty tax results do not invent cargo.

Resources, agents, played cards, secured Court cards, trophies and captives travel between their real table destinations. Transfers use smooth sampled arcs and small staggered groups. Private hands are not inspected. Ambitions, scoring, resource arrangement and turn transitions retain their existing localized highlights; entire player panels no longer bounce. Decorative elements never intercept clicks or issue game commands.

Validation includes exact flight endpoints, reverse-route symmetry, bounded/staggered timing, public-piece-only trophy/captive transfers, actual battle endpoints, zero-dice/reverse suppression, existing multiplayer animation parity tests, camera gesture tests, the full rules/server suite, and isolated browser rehearsals using the production components. No save migration or rules changes.

## Slingshot route planning

Catapult-capable movement opens a local itinerary. Select the departing fleet, click successive highlighted systems on the map, and toggle ships at intermediate stops to leave them behind. The remaining fleet continues by default. The map previews numbered stops and drop-offs; a single confirmation executes the entire route as one undoable decision. Individual movement controls remain available for effects that reveal private information.

The authenticated preview endpoint runs ordinary engine transitions on detached state, returns only route metadata, and requires the current revision. Confirmation validates the whole route again before saving anything. Tests cover intermediate drop-offs, pre-entry rival control, adjacency, revisits, foreign ships, attempts to pick dropped ships back up, Rebel/Shaper restrictions, saved catapult continuations, Sprinter follow-ups, and exact equivalence to individual engine choices. Existing live games do not require a migration.

## Read-only replay

Replay keeps the selected action's actor, full log description, and public changes and relevant public card artwork visible above the board. The adjacent action history groups entries by chapter, round and turn. Selecting an entry establishes its recorded before-position and then animates its after-position, including when rewatching the same action. Backward navigation describes and highlights the action being undone; Replay action watches that action forward again. A bounded 80-entry history window and the existing shared position cache avoid rendering or loading the whole archive at once.

The board, explanation and log remain in one viewport on desktop. Cards and historical player areas expand below them. Replay never sends game decisions, changes live timers, or exposes hidden cards. Tables that predate recording retain the existing coverage notice; earlier positions are not invented. Newly recorded reaction steps attribute the responding actor correctly.
