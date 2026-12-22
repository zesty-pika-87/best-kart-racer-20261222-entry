// Headless playtest: drives the pure race logic through every system.
// Run: node tests/playtest.mjs
import { createRace, stepRace, useItem, hitKart, positionOf, standings } from "../game/src/race.js";
import { TRACK_LENGTH, RACE_LENGTH, SHORTCUT, inShortcut } from "../game/src/track.js";
import { drawItem } from "../game/src/items.js";

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log(`PASS ${name}`); }
  else { failed++; console.log(`FAIL ${name} ${detail}`); }
}
const DT = 1 / 60;
function run(state, input, seconds) {
  for (let t = 0; t < seconds; t += DT) stepRace(state, input, DT);
}
const GAS = { gas: true, brake: false, steer: 0, drift: false, useItem: false };

// Grid: 8 karts, player last row, countdown gates the start.
let s = createRace(7);
check("grid 8 kart", s.karts.length === 8);
check("countdown menahan start", s.phase === "grid" && s.karts[0].speed === 0);
run(s, GAS, 3.4);
check("GO sesudah countdown", s.phase === "racing");
run(s, GAS, 4);
check("akselerasi jalan", s.karts[0].speed > 60, `speed=${s.karts[0].speed}`);
check("posisi terhitung 1-8", positionOf(s, s.karts[0]) >= 1 && positionOf(s, s.karts[0]) <= 8);

// Drift charge then release grants mini-turbo.
s = createRace(11);
s.phase = "racing";
s.karts[0].speed = 100;
run(s, { ...GAS, steer: 1, drift: true }, 1.3);
check("drift ter-charge", s.karts[0].drift >= 1.15, `drift=${s.karts[0].drift}`);
run(s, GAS, 0.1);
check("lepas drift = mini-turbo", s.karts[0].boost > 0.5, `boost=${s.karts[0].boost}`);

// Item pickup from a box row.
s = createRace(13);
s.phase = "racing";
s.karts[0].z = s.boxes[0].z - 30;
s.karts[0].lane = s.boxes[0].lane;
s.karts[0].speed = 90;
run(s, GAS, 0.4);
check("pickup item box", Boolean(s.karts[0].item), `item=${s.karts[0].item}`);

// All four items do their job.
s = createRace(17);
s.phase = "racing";
s.karts[0].item = "chilli";
check("cabai turbo boost", useItem(s, s.karts[0]) && s.karts[0].boost > 2);
s.karts[0].item = "shell";
useItem(s, s.karts[0]);
check("perisai aktif", s.karts[0].shield > 0);
const shieldHeld = hitKart(s, s.karts[0], null);
check("perisai menahan hit sekali", !shieldHeld && s.karts[0].spin === 0 && s.karts[0].shield === 0);
const spun = hitKart(s, s.karts[0], null);
const spunAgain = hitKart(s, s.karts[0], null);
check("hit spin tepat sekali", spun && !spunAgain && s.karts[0].spin > 0);
s.karts[0].spin = 0;
s.karts[1].z = s.karts[0].z + 900;
s.karts[0].item = "ink";
useItem(s, s.karts[0]);
check("tinta spin rival depan", s.karts[1].spin > 0);
s.karts[0].item = "magnet";
useItem(s, s.karts[0]);
check("magnet arus aktif", s.karts[0].magnet > 0);

// Comeback weighting: last place draws magnet far more than leader.
let leaderMagnet = 0;
let lastMagnet = 0;
let rngState = 99;
const rng = () => { rngState = (rngState * 1664525 + 1013904223) >>> 0; return rngState / 4294967296; };
for (let i = 0; i < 4000; i++) {
  if (drawItem(1, 8, rng) === "magnet") leaderMagnet++;
  if (drawItem(8, 8, rng) === "magnet") lastMagnet++;
}
check("item comeback condong ke belakang", lastMagnet > leaderMagnet * 3,
  `leader=${leaderMagnet} last=${lastMagnet}`);

// Shortcut: sand strip grants extra progress vs the same speed on road.
function shortcutGain(lane) {
  const st = createRace(23);
  st.phase = "racing";
  st.karts[0].z = TRACK_LENGTH * (SHORTCUT.from + 0.01);
  st.karts[0].lane = lane;
  st.karts[0].speed = 110;
  const before = st.karts[0].z;
  run(st, GAS, 1.2);
  return st.karts[0].z - before;
}
check("zona shortcut terdeteksi", inShortcut(TRACK_LENGTH * 0.5, SHORTCUT.lane));
check("shortcut lebih cepat", shortcutGain(SHORTCUT.lane) > shortcutGain(0) * 1.25);

// Offroad slows you down.
s = createRace(29);
s.phase = "racing";
s.karts[0].lane = 1.7;
s.karts[0].speed = 110;
run(s, GAS, 1.5);
check("offroad melambat", s.karts[0].speed <= 52, `speed=${s.karts[0].speed}`);

// Full race: an autopilot that steers to centre and uses items finishes.
s = createRace(31);
run(s, GAS, 3.4);
let guard = 0;
while (s.phase !== "finished" && guard++ < 60 * 420) {
  const player = s.karts[0];
  const steer = Math.max(-1, Math.min(1, -player.lane * 1.4));
  stepRace(s, { gas: true, brake: false, steer, drift: false, useItem: Boolean(player.item) }, DT);
}
check("balap penuh sampai finish", s.phase === "finished",
  `phase=${s.phase} z=${Math.round(s.karts[0].z)}/${RACE_LENGTH} t=${s.time.toFixed(0)}`);
check("klasemen 8 nama unik", new Set(standings(s).map((k) => k.name)).size === 8);
check("lap terakhir tercatat", s.playerLapSeen === 3);
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
