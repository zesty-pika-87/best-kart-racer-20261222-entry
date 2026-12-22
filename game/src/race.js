// Pure race logic for Arus Kart: no DOM, so the headless playtest can
// drive a whole Grand Prix and prove every system before any screenshot.
import {
  TRACK_LENGTH, RACE_LENGTH, LAPS, curveAt, inShortcut, itemBoxes,
  BOOST_PADS, lapOf,
} from "./track.js";
import { drawItem } from "./items.js";

export const RACERS = [
  { name: "KAMU", colour: "#ffcf3f", dark: "#b97e06", skill: 1 },
  { name: "SARI", colour: "#ff4b6e", dark: "#a11c3a", skill: 0.985 },
  { name: "BIMO", colour: "#3fa7ff", dark: "#175d99", skill: 0.975 },
  { name: "LARAS", colour: "#37d67a", dark: "#177245", skill: 0.965 },
  { name: "DAMAR", colour: "#ff8a3d", dark: "#9c4c10", skill: 0.955 },
  { name: "INTAN", colour: "#b78bff", dark: "#5f3aa8", skill: 0.945 },
  { name: "RIZKI", colour: "#37d0c4", dark: "#14706a", skill: 0.935 },
  { name: "PUTRI", colour: "#f2f2f2", dark: "#8a8a8a", skill: 0.925 },
];

export const MAX_SPEED = 118;
export const BOOST_SPEED = 152;

function makeKart(def, slot) {
  const row = Math.floor(slot / 2);
  return {
    name: def.name, colour: def.colour, dark: def.dark, skill: def.skill,
    isPlayer: slot === 0,
    z: -row * 150 - (slot % 2) * 40,
    lane: slot % 2 === 0 ? -0.42 : 0.42,
    speed: 0, steerVis: 0,
    item: null, shield: 0, boost: 0, spin: 0, magnet: 0,
    drift: 0, drifting: 0, finished: 0, finishTime: 0,
    wobble: slot * 1.7,
  };
}

export function createRace(seed = 1) {
  let s = seed >>> 0 || 1;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  return {
    phase: "grid", time: 0, countdown: 3.2, rand,
    karts: RACERS.map(makeKart),
    boxes: itemBoxes(),
    slicks: [],
    message: "", messageTime: 0,
    playerLapSeen: 1,
  };
}

export function standings(state) {
  return [...state.karts].sort((a, b) =>
    (b.finished ? 1e9 - b.finishTime : b.z) -
    (a.finished ? 1e9 - a.finishTime : a.z));
}

export function positionOf(state, kart) {
  return standings(state).indexOf(kart) + 1;
}

function say(state, text) {
  state.message = text;
  state.messageTime = 2.2;
}

export function useItem(state, kart) {
  if (!kart.item || kart.spin > 0) return false;
  const id = kart.item;
  kart.item = null;
  if (id === "chilli") {
    kart.boost = Math.max(kart.boost, 2.2);
    if (kart.isPlayer) say(state, "CABAI TURBO!");
  } else if (id === "shell") {
    kart.shield = 9;
    if (kart.isPlayer) say(state, "PERISAI KERANG AKTIF");
  } else if (id === "ink") {
    const ahead = standings(state).filter(
      (k) => k !== kart && !k.finished && k.z > kart.z && k.z - kart.z < 2600);
    const target = ahead[ahead.length - 1];
    if (target) {
      hitKart(state, target, kart);
      if (kart.isPlayer) say(state, `TINTA KENA ${target.name}!`);
    } else {
      state.slicks.push({ z: kart.z - 120, lane: kart.lane, life: 14 });
      if (kart.isPlayer) say(state, "TINTA DITUMPAH DI BELAKANG");
    }
  } else if (id === "magnet") {
    kart.magnet = 2.6;
    if (kart.isPlayer) say(state, "MAGNET ARUS MENARIK!");
  }
  return true;
}

// A hit spins a kart exactly once: shield eats it, spin cannot re-trigger
// while already spinning, and speed bleeds to a crawl then recovers.
export function hitKart(state, kart, from) {
  if (kart.finished || kart.spin > 0) return false;
  if (kart.shield > 0) {
    kart.shield = 0;
    if (kart.isPlayer) say(state, "PERISAI MENAHAN HIT!");
    return false;
  }
  kart.spin = 1.15;
  kart.boost = 0;
  kart.drift = 0;
  if (kart.isPlayer) say(state, "SPIN! KENA TINTA!");
  return true;
}

function stepKart(state, kart, input, dt) {
  const curve = curveAt(Math.max(0, kart.z));
  if (kart.spin > 0) {
    kart.spin -= dt;
    kart.speed = Math.max(14, kart.speed - 190 * dt);
  } else if (input.gas) {
    kart.speed += (kart.boost > 0 ? 62 : 44) * dt;
  } else {
    kart.speed -= 26 * dt;
  }
  if (input.brake) kart.speed -= 95 * dt;

  // Drift: hold drift while steering at speed to charge a mini-turbo.
  const steering = input.steer || 0;
  if (input.drift && steering !== 0 && kart.speed > 52 && kart.spin <= 0) {
    if (kart.drifting === 0) kart.drifting = steering;
    kart.drift = Math.min(1.6, kart.drift + dt);
  } else {
    if (kart.drifting !== 0 && kart.drift >= 0.55) {
      kart.boost = Math.max(kart.boost, kart.drift >= 1.15 ? 1.25 : 0.7);
      if (kart.isPlayer) {
        say(state, kart.drift >= 1.15 ? "MINI-TURBO BESAR!" : "MINI-TURBO!");
      }
    }
    kart.drifting = 0;
    kart.drift = 0;
  }

  const offroad = Math.abs(kart.lane) > 1 && !inShortcut(kart.z, kart.lane);
  let cap = kart.boost > 0 ? BOOST_SPEED : MAX_SPEED;
  if (offroad) cap = Math.min(cap, 46);
  if (kart.magnet > 0) {
    const ahead = standings(state).filter((k) => k !== kart && k.z > kart.z);
    if (ahead.length) cap = Math.max(cap, MAX_SPEED + 34);
  }
  kart.speed = Math.max(0, Math.min(cap, kart.speed));

  // Centrifugal push: fast in a bend without steering drifts you wide.
  const push = curve * (kart.speed / MAX_SPEED) * 0.15 * dt;
  // Drifting turns the kart's nose more than its path: the slide holds
  // a line through the bend instead of spearing off the outside edge.
  const steerRate = kart.drifting !== 0 ? 0.62 : 1.45;
  kart.lane += steering * steerRate * dt * Math.min(1, kart.speed / 60 + 0.15);
  kart.lane -= push;
  kart.lane = Math.max(-2.1, Math.min(2.1, kart.lane));
  kart.steerVis += ((kart.drifting || steering) - kart.steerVis) * Math.min(1, dt * 9);

  kart.z += kart.speed * dt * 3.1;
  if (inShortcut(kart.z, kart.lane) && kart.speed > 40) {
    kart.z += kart.speed * dt * 1.55;
    if (kart.isPlayer && state.messageTime <= 0) say(state, "JALAN PINTAS PASIR!");
  }

  for (const pad of BOOST_PADS) {
    const lapBase = Math.floor(Math.max(0, kart.z) / TRACK_LENGTH) * TRACK_LENGTH;
    const padZ = lapBase + pad.z;
    if (Math.abs(kart.z - padZ) < 46 && Math.abs(kart.lane - pad.lane) < 0.42) {
      kart.boost = Math.max(kart.boost, 1.1);
    }
  }

  if (!kart.item) {
    for (const box of state.boxes) {
      const lapBase = Math.floor(Math.max(0, kart.z) / TRACK_LENGTH) * TRACK_LENGTH;
      const boxZ = lapBase + box.z;
      if (Math.abs(kart.z - boxZ) < 52 && Math.abs(kart.lane - box.lane) < 0.4 &&
          box.takenLap !== lapBase) {
        box.takenLap = lapBase;
        kart.item = drawItem(positionOf(state, kart), state.karts.length, state.rand);
        if (kart.isPlayer) say(state, "DAPAT ITEM — TEKAN E / KLIK");
        break;
      }
    }
  }

  for (const slick of state.slicks) {
    if (Math.abs(kart.z - slick.z) < 44 && Math.abs(kart.lane - slick.lane) < 0.36) {
      if (hitKart(state, kart, null)) slick.life = 0;
    }
  }

  kart.boost = Math.max(0, kart.boost - dt);
  kart.shield = Math.max(0, kart.shield - dt);
  kart.magnet = Math.max(0, kart.magnet - dt);

  if (!kart.finished && kart.z >= RACE_LENGTH) {
    kart.finished = standings(state).filter((k) => k.finished).length + 1;
    kart.finishTime = state.time;
    if (kart.isPlayer) {
      state.phase = "finished";
      say(state, kart.finished === 1 ? "MENANG!" : `FINISH POSISI ${kart.finished}`);
    }
  }
}

function aiInput(state, kart, dt) {
  const player = state.karts[0];
  const gap = kart.z - player.z;
  // Light rubber-banding keeps the pack honest without teleporting.
  const rubber = gap > 3200 ? 0.94 : gap < -3200 ? 1.05 : 1;
  const targetLane = Math.sin(state.time * 0.35 + kart.wobble) * 0.55 -
    curveAt(Math.max(0, kart.z)) * 0.16;
  const steer = Math.max(-1, Math.min(1, (targetLane - kart.lane) * 1.6));
  if (kart.item && state.rand() < dt * 0.35) useItem(state, kart);
  return {
    gas: kart.speed < MAX_SPEED * kart.skill * rubber,
    brake: Math.abs(curveAt(Math.max(0, kart.z))) > 2.1 && kart.speed > 96,
    steer, drift: Math.abs(curveAt(Math.max(0, kart.z))) > 1.5 && kart.speed > 70,
  };
}

export function stepRace(state, playerInput, dt) {
  state.messageTime = Math.max(0, state.messageTime - dt);
  if (state.phase === "grid") {
    state.countdown -= dt;
    if (state.countdown <= 0) {
      state.phase = "racing";
      say(state, "GO!");
    }
    return state;
  }
  if (state.phase === "finished") {
    for (const kart of state.karts) {
      kart.speed = Math.max(0, kart.speed - 30 * dt);
      kart.z += kart.speed * dt * 3.1;
    }
    return state;
  }
  state.time += dt;
  for (const kart of state.karts) {
    if (kart.finished) continue;
    stepKart(state, kart, kart.isPlayer ? playerInput : aiInput(state, kart, dt), dt);
  }
  // Kart-to-kart bumps: overlap slows both, nobody passes through.
  for (let i = 0; i < state.karts.length; i++) {
    for (let j = i + 1; j < state.karts.length; j++) {
      const a = state.karts[i], b = state.karts[j];
      if (Math.abs(a.z - b.z) < 74 && Math.abs(a.lane - b.lane) < 0.34) {
        const slower = a.speed < b.speed ? a : b;
        const faster = slower === a ? b : a;
        faster.speed = Math.max(slower.speed, faster.speed - 60 * dt);
        faster.lane += (faster.lane >= slower.lane ? 1 : -1) * dt * 0.7;
      }
    }
  }
  state.slicks = state.slicks.filter((s) => (s.life -= dt) > 0);
  const lap = lapOf(Math.max(0, state.karts[0].z));
  if (lap > state.playerLapSeen) {
    state.playerLapSeen = lap;
    say(state, lap >= LAPS ? "LAP TERAKHIR!" : `LAP ${lap}/${LAPS}`);
  }
  if (playerInput.useItem) useItem(state, state.karts[0]);
  return state;
}

export function raceSummary(state) {
  const order = standings(state);
  return {
    phase: state.phase,
    time: Math.round(state.time * 10) / 10,
    playerPosition: positionOf(state, state.karts[0]),
    playerLap: lapOf(Math.max(0, state.karts[0].z)),
    leader: order[0].name,
    order: order.map((k) => k.name),
  };
}
