// Selat Sprint circuit: a coastal loop built from road segments.
// Each segment carries a curve value; the renderer bends the road by it
// and the race logic slows karts that fight the bend at full speed.
export const SEG_LEN = 60;
export const ROAD_HALF = 1;

const PLAN = [
  [0, 26], [0.6, 18], [1.4, 22], [0.4, 14], [-0.8, 20], [-1.8, 24],
  [-0.5, 12], [0, 18], [1.1, 20], [2.2, 18], [0.8, 12], [-0.4, 16],
  [-1.5, 22], [-2.4, 16], [-0.7, 14], [0.3, 20], [1.6, 24], [0.5, 14],
  [-1.0, 18], [-0.2, 16], [0, 30],
];

export function buildTrack() {
  const segments = [];
  for (const [curve, count] of PLAN) {
    for (let i = 0; i < count; i++) segments.push({ curve, index: segments.length });
  }
  return segments;
}

export const TRACK = buildTrack();
export const TRACK_SEGMENTS = TRACK.length;
export const TRACK_LENGTH = TRACK_SEGMENTS * SEG_LEN;
export const LAPS = 3;
export const RACE_LENGTH = TRACK_LENGTH * LAPS;

export function segmentAt(z) {
  const wrapped = ((z % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  return TRACK[Math.floor(wrapped / SEG_LEN) % TRACK_SEGMENTS];
}

export function curveAt(z) {
  return segmentAt(z).curve;
}

// The sand shortcut sits on the left shoulder of the long right sweeper.
// Riding it (lane far left) inside the zone grants extra progress, but
// the strip is narrow: stray further and the deep sand slows you down.
export const SHORTCUT = { from: 0.46, to: 0.545, lane: -1.5, width: 0.52 };

export function inShortcut(z, lane) {
  const wrapped = ((z % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  const frac = wrapped / TRACK_LENGTH;
  return frac >= SHORTCUT.from && frac <= SHORTCUT.to &&
    Math.abs(lane - SHORTCUT.lane) <= SHORTCUT.width;
}

export function shortcutAhead(z) {
  const wrapped = ((z % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  const frac = wrapped / TRACK_LENGTH;
  return frac > SHORTCUT.from - 0.06 && frac < SHORTCUT.to;
}

// Item box rows: fixed fractions of the lap, three lanes each.
export const ITEM_ROWS = [0.08, 0.24, 0.4, 0.58, 0.74, 0.9, 0.982];
export const ITEM_LANES = [-0.55, 0, 0.55];

export function itemBoxes() {
  const boxes = [];
  for (const frac of ITEM_ROWS) {
    for (const lane of ITEM_LANES) {
      boxes.push({ z: frac * TRACK_LENGTH, lane, takenLap: -1 });
    }
  }
  return boxes;
}

// Boost pads on the racing line after the two hardest bends.
export const BOOST_PADS = [
  { z: 0.335 * TRACK_LENGTH, lane: 0.25 },
  { z: 0.665 * TRACK_LENGTH, lane: -0.25 },
  { z: 0.505 * TRACK_LENGTH, lane: SHORTCUT.lane },
];

export function lapOf(z) {
  return Math.min(LAPS, Math.floor(z / TRACK_LENGTH) + 1);
}

export function minimapPoint(frac) {
  // A hand-drawn loop shape for the minimap, param by lap fraction.
  const t = frac * Math.PI * 2;
  const x = Math.sin(t) * 0.78 + Math.sin(t * 2 + 1.2) * 0.22;
  const y = -Math.cos(t) * 0.82 + Math.sin(t * 3) * 0.12;
  return { x, y };
}
