// Sunset pseudo-3D renderer: segmented coastal road, chunky karts with
// distinct colours, item boxes that read at a glance, and a HUD that
// shows lap, position, held item and the minimap in every frame.
import { SEG_LEN, TRACK_LENGTH, LAPS, SHORTCUT, lapOf, minimapPoint } from "./track.js";
import { ITEMS } from "./items.js";
import { positionOf, standings } from "./race.js";

export const W = 1280;
export const H = 720;
const HORIZON = 300;
const CAMERA = 0.84;

function project(dz) {
  const scale = CAMERA / Math.max(1, dz / SEG_LEN);
  return {
    scale,
    y: HORIZON + (H - HORIZON) * Math.min(1, scale * 1.22),
    roadHalf: 840 * scale,
  };
}

function roadOffsets(state) {
  const player = state.karts[0];
  const rows = [];
  let curveAcc = 0;
  let dx = 0;
  for (let n = 0; n < 72; n++) {
    const dz = n * SEG_LEN + (SEG_LEN - ((player.z % SEG_LEN) + SEG_LEN) % SEG_LEN);
    const segIndex = Math.floor((player.z + dz) / SEG_LEN);
    const p = project(dz + SEG_LEN);
    rows.push({ n, dz, segIndex, ...p, curveAcc });
    const curve = state.trackCurve(segIndex);
    dx += curve * 0.028;
    curveAcc += dx;
  }
  return rows;
}

function offsetAt(rows, dz) {
  const n = Math.max(0, Math.min(rows.length - 1, Math.floor(dz / SEG_LEN)));
  return rows[n];
}

function drawSky(ctx, state) {
  const sky = ctx.createLinearGradient(0, 0, 0, HORIZON + 60);
  sky.addColorStop(0, "#2b1b5e");
  sky.addColorStop(0.45, "#8e2a6b");
  sky.addColorStop(0.78, "#ff7a45");
  sky.addColorStop(1, "#ffc46b");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, HORIZON + 60);
  // Sun low over the strait.
  const sun = ctx.createRadialGradient(880, 252, 8, 880, 252, 130);
  sun.addColorStop(0, "rgba(255,236,170,0.95)");
  sun.addColorStop(0.35, "rgba(255,180,90,0.75)");
  sun.addColorStop(1, "rgba(255,140,70,0)");
  ctx.fillStyle = sun;
  ctx.fillRect(700, 90, 380, 300);
  ctx.fillStyle = "#ffe9a8";
  ctx.beginPath(); ctx.arc(880, 252, 44, 0, Math.PI * 2); ctx.fill();
  // Volcano silhouettes and sea glitter.
  ctx.fillStyle = "#3a2158";
  ctx.beginPath();
  ctx.moveTo(0, HORIZON); ctx.lineTo(150, 190); ctx.lineTo(300, HORIZON);
  ctx.lineTo(430, 226); ctx.lineTo(560, HORIZON); ctx.lineTo(760, 238);
  ctx.lineTo(900, HORIZON); ctx.lineTo(1080, 205); ctx.lineTo(1280, HORIZON);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#241243";
  ctx.fillRect(0, HORIZON - 6, W, 10);
  ctx.fillStyle = "rgba(255,220,150,0.5)";
  for (let i = 0; i < 26; i++) {
    const x = 760 + ((i * 67 + Math.floor(state.time * 30)) % 240);
    ctx.fillRect(x, HORIZON + 4 + (i % 5) * 5, 22, 2);
  }
  // Clouds.
  ctx.fillStyle = "rgba(255,190,160,0.55)";
  for (const [x, y, w] of [[140, 84, 190], [470, 58, 240], [1010, 96, 210], [700, 130, 150]]) {
    ctx.beginPath();
    ctx.ellipse(x, y, w / 2, 17, 0, 0, Math.PI * 2);
    ctx.ellipse(x + w * 0.24, y + 8, w / 3, 13, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawRoad(ctx, state, rows) {
  const player = state.karts[0];
  // Ground: sand left, grass right, alternating mow bands.
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i];
    const next = rows[i + 1] || { y: H + 40, roadHalf: row.roadHalf * 1.25, curveAcc: row.curveAcc };
    const band = Math.abs(row.segIndex) % 2 === 0;
    ctx.fillStyle = band ? "#2e9e5b" : "#278a4e";
    ctx.fillRect(0, row.y, W, next.y - row.y + 2);
    ctx.fillStyle = band ? "#f2d492" : "#e8c67e";
    const cx = W / 2 + row.curveAcc * row.roadHalf - player.lane * row.roadHalf;
    const ncx = W / 2 + next.curveAcc * next.roadHalf - player.lane * next.roadHalf;
    // Sand shoulder on the left, wide enough for the shortcut strip.
    ctx.beginPath();
    ctx.moveTo(cx - row.roadHalf * 2.15, row.y);
    ctx.lineTo(cx - row.roadHalf * 1.02, row.y);
    ctx.lineTo(ncx - next.roadHalf * 1.02, next.y);
    ctx.lineTo(ncx - next.roadHalf * 2.15, next.y);
    ctx.closePath(); ctx.fill();
    // Asphalt with clear red-white edges (criterion 4).
    ctx.fillStyle = band ? "#4a4a58" : "#43434f";
    ctx.beginPath();
    ctx.moveTo(cx - row.roadHalf, row.y);
    ctx.lineTo(cx + row.roadHalf, row.y);
    ctx.lineTo(ncx + next.roadHalf, next.y);
    ctx.lineTo(ncx - next.roadHalf, next.y);
    ctx.closePath(); ctx.fill();
    for (const side of [-1, 1]) {
      ctx.fillStyle = band ? "#e83a3a" : "#f5f5f5";
      ctx.beginPath();
      ctx.moveTo(cx + side * row.roadHalf, row.y);
      ctx.lineTo(cx + side * row.roadHalf * 1.09, row.y);
      ctx.lineTo(ncx + side * next.roadHalf * 1.09, next.y);
      ctx.lineTo(ncx + side * next.roadHalf, next.y);
      ctx.closePath(); ctx.fill();
    }
    // Centre dashes.
    if (band) {
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      const dashW = Math.max(1, row.roadHalf * 0.035);
      ctx.beginPath();
      ctx.moveTo(cx - dashW, row.y);
      ctx.lineTo(cx + dashW, row.y);
      ctx.lineTo(ncx + dashW * 1.4, next.y);
      ctx.lineTo(ncx - dashW * 1.4, next.y);
      ctx.closePath(); ctx.fill();
    }
    row.cx = cx;
  }
}

function screenPos(state, rows, z, lane) {
  const player = state.karts[0];
  const dz = z - player.z;
  if (dz < -SEG_LEN || dz > 72 * SEG_LEN) return null;
  const row = offsetAt(rows, Math.max(0, dz));
  const p = project(Math.max(SEG_LEN * 0.4, dz + SEG_LEN));
  const x = W / 2 + row.curveAcc * p.roadHalf + (lane - player.lane) * p.roadHalf;
  return { x, y: p.y, scale: p.scale, roadHalf: p.roadHalf, dz };
}

function drawPalm(ctx, x, y, s, flip) {
  ctx.strokeStyle = "#6b4423";
  ctx.lineWidth = Math.max(2, 9 * s);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + flip * 26 * s, y - 90 * s, x + flip * 52 * s, y - 150 * s);
  ctx.stroke();
  ctx.strokeStyle = "#1f8a4c";
  ctx.lineWidth = Math.max(2, 7 * s);
  for (let i = 0; i < 6; i++) {
    const a = -0.4 - i * 0.42;
    ctx.beginPath();
    ctx.moveTo(x + flip * 52 * s, y - 150 * s);
    ctx.quadraticCurveTo(
      x + flip * 52 * s + Math.cos(a) * 70 * s,
      y - 150 * s + Math.sin(a) * 46 * s - 18 * s,
      x + flip * 52 * s + Math.cos(a) * 112 * s,
      y - 150 * s + Math.sin(a) * 70 * s + 26 * s);
    ctx.stroke();
  }
}

function drawScenery(ctx, state, rows) {
  const player = state.karts[0];
  for (let i = rows.length - 1; i >= 0; i -= 3) {
    const row = rows[i];
    const seg = row.segIndex;
    const kind = ((seg % 9) + 9) % 9;
    const s = row.scale;
    if (s < 0.035) continue;
    const leftX = row.cx - row.roadHalf * 1.75;
    const rightX = row.cx + row.roadHalf * 1.55;
    if (kind === 0) drawPalm(ctx, leftX, row.y, s * 1.7, 1);
    if (kind === 4) drawPalm(ctx, rightX, row.y, s * 1.7, -1);
    if (kind === 2) {
      // Beach hut with a striped roof.
      const w = 150 * s, h = 92 * s;
      ctx.fillStyle = "#fff3d6";
      ctx.fillRect(rightX - w / 2, row.y - h, w, h);
      ctx.fillStyle = "#e83a3a";
      ctx.beginPath();
      ctx.moveTo(rightX - w * 0.62, row.y - h);
      ctx.lineTo(rightX, row.y - h * 1.55);
      ctx.lineTo(rightX + w * 0.62, row.y - h);
      ctx.closePath(); ctx.fill();
    }
    if (kind === 6) {
      // Lighthouse on the point.
      const w = 54 * s, h = 300 * s;
      ctx.fillStyle = "#f5f5f5";
      ctx.fillRect(leftX - w / 2, row.y - h, w, h);
      ctx.fillStyle = "#e83a3a";
      ctx.fillRect(leftX - w / 2, row.y - h * 0.78, w, h * 0.16);
      ctx.fillRect(leftX - w / 2, row.y - h * 0.42, w, h * 0.16);
      ctx.fillStyle = "#ffe9a8";
      ctx.beginPath(); ctx.arc(leftX, row.y - h - 12 * s, 20 * s, 0, Math.PI * 2); ctx.fill();
    }
    void player;
  }
}

export function drawKart(ctx, x, y, w, kart, opts = {}) {
  const h = w * 0.62;
  const spin = kart.spin > 0 ? Math.sin(kart.spin * 22) * 0.9 : 0;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((kart.steerVis || 0) * 0.1 + spin);
  // Shadow.
  ctx.fillStyle = "rgba(0,0,0,0.32)";
  ctx.beginPath(); ctx.ellipse(0, 2, w * 0.52, h * 0.13, 0, 0, Math.PI * 2); ctx.fill();
  // Boost flames read instantly.
  if (kart.boost > 0) {
    for (const side of [-1, 1]) {
      const flame = ctx.createLinearGradient(0, -h * 0.2, 0, h * 0.75);
      flame.addColorStop(0, "#fff3a0");
      flame.addColorStop(0.45, "#ff8a3d");
      flame.addColorStop(1, "rgba(255,60,30,0)");
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(side * w * 0.2 - w * 0.09, -h * 0.18);
      ctx.lineTo(side * w * 0.2 + w * 0.09, -h * 0.18);
      ctx.lineTo(side * w * 0.2, h * (0.55 + Math.random() * 0.3));
      ctx.closePath(); ctx.fill();
    }
  }
  // Wheels.
  ctx.fillStyle = "#17171c";
  for (const [wx, wy, ww, wh] of [
    [-0.46, -0.34, 0.2, 0.34], [0.26, -0.34, 0.2, 0.34],
    [-0.4, -0.62, 0.16, 0.26], [0.24, -0.62, 0.16, 0.26],
  ]) {
    ctx.beginPath();
    ctx.roundRect(wx * w, wy * h, ww * w, wh * h, w * 0.05);
    ctx.fill();
    ctx.fillStyle = "#cfd6dd";
    ctx.beginPath();
    ctx.arc((wx + ww / 2) * w, (wy + wh / 2) * h, ww * w * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#17171c";
  }
  // Body shell in the racer's colour.
  ctx.fillStyle = kart.colour;
  ctx.beginPath();
  ctx.moveTo(-w * 0.42, -h * 0.3);
  ctx.quadraticCurveTo(-w * 0.44, -h * 0.72, -w * 0.18, -h * 0.78);
  ctx.lineTo(w * 0.18, -h * 0.78);
  ctx.quadraticCurveTo(w * 0.44, -h * 0.72, w * 0.42, -h * 0.3);
  ctx.quadraticCurveTo(0, -h * 0.14, -w * 0.42, -h * 0.3);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = kart.dark;
  ctx.fillRect(-w * 0.42, -h * 0.36, w * 0.84, h * 0.09);
  // Rear wing + exhausts.
  ctx.fillStyle = kart.dark;
  ctx.fillRect(-w * 0.4, -h * 0.94, w * 0.8, h * 0.1);
  ctx.fillRect(-w * 0.3, -h * 0.86, w * 0.08, h * 0.14);
  ctx.fillRect(w * 0.22, -h * 0.86, w * 0.08, h * 0.14);
  ctx.fillStyle = "#9aa4ae";
  ctx.beginPath(); ctx.arc(-w * 0.2, -h * 0.22, w * 0.055, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(w * 0.2, -h * 0.22, w * 0.055, 0, Math.PI * 2); ctx.fill();
  // Seat back, driver torso and arms reaching for the wheel.
  ctx.fillStyle = "#20242e";
  ctx.beginPath();
  ctx.roundRect(-w * 0.21, -h * 0.98, w * 0.42, h * 0.52, w * 0.09);
  ctx.fill();
  ctx.fillStyle = kart.dark;
  ctx.beginPath(); ctx.ellipse(0, -h * 0.8, w * 0.17, h * 0.19, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = kart.dark;
  ctx.lineWidth = Math.max(3, w * 0.07);
  ctx.lineCap = "round";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * w * 0.14, -h * 0.84);
    ctx.quadraticCurveTo(side * w * 0.3, -h * 0.78, side * w * 0.24, -h * 0.62);
    ctx.stroke();
  }
  // Steering wheel the hands are holding.
  ctx.strokeStyle = "#17171c";
  ctx.lineWidth = Math.max(3, w * 0.045);
  ctx.beginPath(); ctx.arc(0, -h * 0.66, w * 0.16, 0, Math.PI * 2); ctx.stroke();
  // Helmet in the racer's colour with a white centre stripe and visor.
  ctx.fillStyle = kart.colour;
  ctx.beginPath(); ctx.arc(0, -h * 1.04, w * 0.165, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = kart.dark;
  ctx.beginPath();
  ctx.arc(0, -h * 1.04, w * 0.165, Math.PI * 1.18, Math.PI * 1.82);
  ctx.lineTo(w * 0.05, -h * 1.04);
  ctx.lineTo(-w * 0.05, -h * 1.04);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#20242e";
  ctx.beginPath();
  ctx.roundRect(-w * 0.13, -h * 1.08, w * 0.26, h * 0.1, w * 0.04);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.fillRect(-w * 0.1, -h * 1.065, w * 0.07, h * 0.03);
  // Drift sparks.
  if (kart.drifting) {
    ctx.fillStyle = kart.drift >= 1.15 ? "#ff8a3d" : "#57c8ff";
    for (let i = 0; i < 7; i++) {
      const sx = (Math.random() - 0.5) * w * 0.9;
      ctx.beginPath();
      ctx.arc(sx, -h * 0.04 + Math.random() * h * 0.08, w * 0.022, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  if (kart.shield > 0) {
    ctx.strokeStyle = "rgba(55,208,196,0.9)";
    ctx.lineWidth = Math.max(2, w * 0.03);
    ctx.beginPath(); ctx.arc(x, y - h * 0.55, w * 0.58, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "rgba(55,208,196,0.14)";
    ctx.beginPath(); ctx.arc(x, y - h * 0.55, w * 0.58, 0, Math.PI * 2); ctx.fill();
  }
  if (opts.label && w > 54) {
    ctx.font = `800 ${Math.max(13, w * 0.16)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(20,10,40,0.85)";
    ctx.strokeText(kart.name, x, y - h * 1.34);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(kart.name, x, y - h * 1.34);
  }
}

function drawEntities(ctx, state, rows) {
  const player = state.karts[0];
  const lapBase = Math.floor(Math.max(0, player.z) / TRACK_LENGTH) * TRACK_LENGTH;
  const drawables = [];
  for (const box of state.boxes) {
    for (const base of [lapBase, lapBase + TRACK_LENGTH]) {
      const z = base + box.z;
      if (box.takenLap === base) continue;
      const pos = screenPos(state, rows, z, box.lane);
      if (pos) drawables.push({ dz: pos.dz, draw: () => drawItemBox(ctx, pos, state.time) });
    }
  }
  for (const slick of state.slicks) {
    const pos = screenPos(state, rows, slick.z, slick.lane);
    if (pos) drawables.push({ dz: pos.dz, draw: () => {
      ctx.fillStyle = "rgba(40,16,80,0.88)";
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y, pos.roadHalf * 0.3, pos.roadHalf * 0.07, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#b78bff";
      ctx.font = `${Math.max(10, pos.roadHalf * 0.16)}px system-ui`;
      ctx.textAlign = "center";
      ctx.fillText("🦑", pos.x, pos.y - pos.roadHalf * 0.05);
    } });
  }
  // Finish gantry at the lap line ahead.
  const finishZ = (Math.floor(Math.max(0, player.z) / TRACK_LENGTH) + 1) * TRACK_LENGTH;
  const fpos = screenPos(state, rows, finishZ, 0);
  if (fpos && fpos.dz > 0) drawables.push({ dz: fpos.dz, draw: () => drawGantry(ctx, fpos) });
  // Shortcut sign.
  const signZ = lapBase + (SHORTCUT.from + 0.032) * TRACK_LENGTH;
  const spos = screenPos(state, rows, signZ, -1.25);
  if (spos && spos.dz > 0) drawables.push({ dz: spos.dz, draw: () => drawShortcutSign(ctx, spos) });

  for (const kart of state.karts) {
    if (kart.isPlayer) continue;
    const pos = screenPos(state, rows, kart.z, kart.lane);
    if (!pos) continue;
    drawables.push({ dz: pos.dz, draw: () =>
      drawKart(ctx, pos.x, pos.y, Math.max(22, pos.roadHalf * 0.8), kart, { label: true }) });
  }
  drawables.sort((a, b) => b.dz - a.dz);
  for (const d of drawables) d.draw();
}

function drawItemBox(ctx, pos, time) {
  const s = Math.max(12, pos.roadHalf * 0.34);
  const bob = Math.sin(time * 3.2 + pos.x * 0.01) * s * 0.12;
  const y = pos.y - s * 0.72 + bob;
  ctx.save();
  ctx.translate(pos.x, y);
  ctx.rotate(Math.sin(time * 2.1) * 0.16);
  const grad = ctx.createLinearGradient(-s / 2, -s / 2, s / 2, s / 2);
  grad.addColorStop(0, "#ffe066");
  grad.addColorStop(0.55, "#ff9f2e");
  grad.addColorStop(1, "#ff5d8f");
  ctx.fillStyle = grad;
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = Math.max(2, s * 0.07);
  ctx.beginPath(); ctx.roundRect(-s / 2, -s / 2, s, s, s * 0.18); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.font = `900 ${s * 0.62}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("?", 0, s * 0.04);
  ctx.restore();
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.beginPath();
  ctx.ellipse(pos.x, pos.y, s * 0.42, s * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawGantry(ctx, pos) {
  const w = pos.roadHalf * 2.35;
  const h = Math.max(30, pos.roadHalf * 1.15);
  ctx.fillStyle = "#2b1b5e";
  ctx.fillRect(pos.x - w / 2, pos.y - h, Math.max(4, w * 0.035), h);
  ctx.fillRect(pos.x + w / 2 - w * 0.035, pos.y - h, Math.max(4, w * 0.035), h);
  // Checker banner.
  const bannerH = h * 0.3;
  const cells = 14;
  for (let i = 0; i < cells; i++) {
    for (let j = 0; j < 2; j++) {
      ctx.fillStyle = (i + j) % 2 ? "#17171c" : "#ffffff";
      ctx.fillRect(pos.x - w / 2 + (w / cells) * i, pos.y - h + (bannerH / 2) * j,
        w / cells + 1, bannerH / 2 + 1);
    }
  }
  ctx.fillStyle = "#ffcf3f";
  ctx.font = `900 ${Math.max(14, bannerH * 0.92)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.lineWidth = 5;
  ctx.strokeStyle = "#2b1b5e";
  ctx.strokeText("FINISH", pos.x, pos.y - h + bannerH * 1.62);
  ctx.fillText("FINISH", pos.x, pos.y - h + bannerH * 1.62);
}

function drawShortcutSign(ctx, pos) {
  const s = Math.max(16, pos.roadHalf * 0.5);
  ctx.fillStyle = "#6b4423";
  ctx.fillRect(pos.x - s * 0.05, pos.y - s * 1.1, s * 0.1, s * 1.1);
  ctx.fillStyle = "#ffb020";
  ctx.strokeStyle = "#2b1b5e";
  ctx.lineWidth = Math.max(2, s * 0.06);
  ctx.beginPath();
  ctx.moveTo(pos.x - s * 0.85, pos.y - s * 1.55);
  ctx.lineTo(pos.x + s * 0.35, pos.y - s * 1.55);
  ctx.lineTo(pos.x + s * 0.85, pos.y - s * 1.28);
  ctx.lineTo(pos.x + s * 0.35, pos.y - s * 1.0);
  ctx.lineTo(pos.x - s * 0.85, pos.y - s * 1.0);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#2b1b5e";
  ctx.font = `900 ${s * 0.34}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText("PINTAS ◀", pos.x - s * 0.08, pos.y - s * 1.16);
}

function panel(ctx, x, y, w, h, fill = "rgba(24,12,52,0.78)") {
  ctx.fillStyle = fill;
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.fill(); ctx.stroke();
}

function drawHud(ctx, state) {
  const player = state.karts[0];
  const pos = positionOf(state, player);
  const lap = lapOf(Math.max(0, player.z));
  // Title ribbon.
  ctx.textAlign = "center";
  ctx.font = "900 40px system-ui, sans-serif";
  ctx.lineWidth = 8;
  ctx.strokeStyle = "#2b1b5e";
  ctx.strokeText("ARUS KART", W / 2, 52);
  const titleGrad = ctx.createLinearGradient(W / 2 - 160, 0, W / 2 + 160, 0);
  titleGrad.addColorStop(0, "#ffcf3f");
  titleGrad.addColorStop(0.55, "#ff7a45");
  titleGrad.addColorStop(1, "#ff4b6e");
  ctx.fillStyle = titleGrad;
  ctx.fillText("ARUS KART", W / 2, 52);
  ctx.font = "800 17px system-ui, sans-serif";
  ctx.fillStyle = "#ffffff";
  ctx.strokeText("SELAT SPRINT • 8 KART • 3 LAP", W / 2, 78);
  ctx.fillText("SELAT SPRINT • 8 KART • 3 LAP", W / 2, 78);

  // Lap + position, huge and readable at 768px.
  panel(ctx, 26, 24, 252, 104);
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffd166";
  ctx.font = "900 25px system-ui, sans-serif";
  ctx.fillText(`LAP ${lap}/${LAPS}`, 48, 64);
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 46px system-ui, sans-serif";
  ctx.fillText(`POS ${pos}`, 48, 114);
  ctx.font = "800 24px system-ui, sans-serif";
  ctx.fillStyle = "#cdbcf5";
  ctx.fillText("/8", 196, 114);

  // Standings tower.
  panel(ctx, 26, 144, 196, 252);
  ctx.font = "900 19px system-ui, sans-serif";
  ctx.fillStyle = "#ffd166";
  ctx.fillText("KLASEMEN", 44, 172);
  standings(state).forEach((kart, i) => {
    const y = 200 + i * 24;
    ctx.fillStyle = kart.colour;
    ctx.beginPath(); ctx.roundRect(44, y - 14, 20, 15, 4); ctx.fill();
    ctx.fillStyle = kart.isPlayer ? "#ffcf3f" : "#ffffff";
    ctx.font = `${kart.isPlayer ? "900" : "700"} 18px system-ui, sans-serif`;
    ctx.fillText(`${i + 1}. ${kart.name}`, 74, y);
  });

  // Minimap with every kart as a coloured dot.
  panel(ctx, 1046, 24, 208, 208);
  ctx.strokeStyle = "rgba(255,255,255,0.75)";
  ctx.lineWidth = 13;
  ctx.lineJoin = "round";
  ctx.beginPath();
  for (let i = 0; i <= 60; i++) {
    const p = minimapPoint(i / 60);
    const x = 1150 + p.x * 78, y = 128 + p.y * 78;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.strokeStyle = "#4a4a58";
  ctx.lineWidth = 8;
  ctx.stroke();
  for (const kart of state.karts) {
    const frac = (((kart.z % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH) / TRACK_LENGTH;
    const p = minimapPoint(frac);
    ctx.fillStyle = kart.colour;
    ctx.strokeStyle = "#17171c";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(1150 + p.x * 78, 128 + p.y * 78, kart.isPlayer ? 8 : 6, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 16px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("SELAT SPRINT", 1150, 222);

  // Held item + speed.
  panel(ctx, 1018, 540, 236, 150);
  ctx.textAlign = "center";
  if (player.item) {
    const item = ITEMS[player.item];
    ctx.font = "54px system-ui, sans-serif";
    ctx.fillText(item.icon, 1136, 606);
    ctx.fillStyle = item.colour;
    ctx.font = "900 21px system-ui, sans-serif";
    ctx.fillText(item.name, 1136, 638);
    ctx.fillStyle = "#cdbcf5";
    ctx.font = "700 15px system-ui, sans-serif";
    ctx.fillText("E / KLIK untuk pakai", 1136, 662);
  } else {
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.font = "900 44px system-ui, sans-serif";
    ctx.fillText("?", 1136, 606);
    ctx.font = "800 17px system-ui, sans-serif";
    ctx.fillText("AMBIL ITEM BOX", 1136, 638);
  }
  panel(ctx, 838, 612, 162, 78);
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 38px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`${Math.round(player.speed * 1.62)}`, 919, 656);
  ctx.font = "800 15px system-ui, sans-serif";
  ctx.fillStyle = "#ffd166";
  ctx.fillText("km/j", 919, 678);

  // Drift charge meter.
  if (player.drifting || player.drift > 0) {
    panel(ctx, 470, 646, 340, 44, "rgba(24,12,52,0.85)");
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 19px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(player.drift >= 1.15 ? "DRIFT MAX — LEPAS!" : "DRIFT…", W / 2, 668);
    ctx.fillStyle = "rgba(255,255,255,0.25)";
    ctx.fillRect(492, 676, 296, 8);
    ctx.fillStyle = player.drift >= 1.15 ? "#ff8a3d" : "#57c8ff";
    ctx.fillRect(492, 676, 296 * Math.min(1, player.drift / 1.15), 8);
  }

  if (state.messageTime > 0 && state.message) {
    ctx.font = "900 44px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.lineWidth = 9;
    ctx.strokeStyle = "#2b1b5e";
    ctx.strokeText(state.message, W / 2, 168);
    ctx.fillStyle = "#ffcf3f";
    ctx.fillText(state.message, W / 2, 168);
  }

  // Rear-view mirror: the pack behind you, coloured karts closing in.
  panel(ctx, 26, 470, 252, 128);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(34, 478, 236, 96, 12); ctx.clip();
  const mirrorSky = ctx.createLinearGradient(0, 478, 0, 574);
  mirrorSky.addColorStop(0, "#8e2a6b");
  mirrorSky.addColorStop(0.55, "#ff7a45");
  mirrorSky.addColorStop(0.56, "#278a4e");
  mirrorSky.addColorStop(1, "#2e9e5b");
  ctx.fillStyle = mirrorSky;
  ctx.fillRect(34, 478, 236, 96);
  ctx.fillStyle = "#43434f";
  ctx.beginPath();
  ctx.moveTo(128, 532); ctx.lineTo(176, 532); ctx.lineTo(238, 574); ctx.lineTo(66, 574);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(152, 532); ctx.lineTo(152, 574); ctx.stroke();
  for (const kart of state.karts) {
    if (kart.isPlayer) continue;
    const behind = player.z - kart.z;
    if (behind < -200 || behind > 2600) continue;
    const closeness = 1 - Math.max(0, behind) / 2600;
    const mx = 152 + (kart.lane - player.lane) * 62 * (0.4 + closeness);
    const my = 574 - closeness * 34;
    const mw = 16 + closeness * 52;
    drawKart(ctx, mx, my, mw, kart, {});
  }
  ctx.restore();
  ctx.fillStyle = "#ffd166";
  ctx.font = "900 15px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("◀ KACA SPION — DI BELAKANGMU", 40, 592);

  panel(ctx, 26, 662, 470, 40, "rgba(24,12,52,0.72)");
  ctx.font = "700 16px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffffff";
  ctx.fillText("W/↑ gas • A D belok • SHIFT drift • E item • P jeda", 44, 688);
}

function drawCountdown(ctx, state) {
  if (state.phase !== "grid") return;
  const n = Math.ceil(state.countdown);
  ctx.textAlign = "center";
  ctx.font = "900 150px system-ui, sans-serif";
  ctx.lineWidth = 16;
  ctx.strokeStyle = "#2b1b5e";
  const text = n > 0 ? String(n) : "GO!";
  ctx.strokeText(text, W / 2, 360);
  ctx.fillStyle = "#ffcf3f";
  ctx.fillText(text, W / 2, 360);
  ctx.font = "900 30px system-ui, sans-serif";
  ctx.strokeText("GRID 8 KART — SIAP?", W / 2, 412);
  ctx.fillStyle = "#ffffff";
  ctx.fillText("GRID 8 KART — SIAP?", W / 2, 412);
}

function drawFinish(ctx, state) {
  if (state.phase !== "finished") return;
  const player = state.karts[0];
  // Confetti.
  const colours = ["#ffcf3f", "#ff4b6e", "#37d0c4", "#3fa7ff", "#37d67a"];
  for (let i = 0; i < 130; i++) {
    ctx.fillStyle = colours[i % colours.length];
    const x = (i * 97 + state.time * 40) % W;
    const y = (i * 61 + state.time * 120) % 520;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(i + state.time * 3);
    ctx.fillRect(-7, -3, 14, 6);
    ctx.restore();
  }
  panel(ctx, 390, 150, 500, 430, "rgba(24,12,52,0.92)");
  ctx.textAlign = "center";
  ctx.font = "900 64px system-ui, sans-serif";
  ctx.fillStyle = player.finished === 1 ? "#ffcf3f" : "#ffffff";
  ctx.fillText(player.finished === 1 ? "🏆 MENANG!" : `FINISH #${player.finished}`, W / 2, 232);
  ctx.font = "800 22px system-ui, sans-serif";
  ctx.fillStyle = "#cdbcf5";
  ctx.fillText(`Waktu ${state.time.toFixed(1)} detik • 3 lap Selat Sprint`, W / 2, 268);
  standings(state).forEach((kart, i) => {
    const y = 312 + i * 30;
    ctx.fillStyle = kart.colour;
    ctx.beginPath(); ctx.roundRect(500, y - 17, 26, 19, 5); ctx.fill();
    ctx.fillStyle = kart.isPlayer ? "#ffcf3f" : "#ffffff";
    ctx.font = `${kart.isPlayer ? "900" : "700"} 22px system-ui, sans-serif`;
    ctx.textAlign = "left";
    ctx.fillText(`${i + 1}. ${kart.name}`, 542, y);
    ctx.textAlign = "center";
  });
  ctx.font = "900 24px system-ui, sans-serif";
  ctx.fillStyle = "#37d0c4";
  ctx.fillText("TEKAN R — BALAP LAGI", W / 2, 556);
}

export function drawScene(ctx, state) {
  drawSky(ctx, state);
  const rows = roadOffsets(state);
  drawRoad(ctx, state, rows);
  drawScenery(ctx, state, rows);
  drawEntities(ctx, state, rows);
  const player = state.karts[0];
  const bounce = Math.sin(state.time * 22) * Math.min(3, player.speed / 40);
  drawKart(ctx, W / 2, H - 26 + bounce, 300, player, {});
  if (player.boost > 0) {
    ctx.strokeStyle = "rgba(255,255,255,0.4)";
    ctx.lineWidth = 3;
    for (let i = 0; i < 12; i++) {
      const y = 180 + ((i * 83 + state.time * 900) % 480);
      const x = i % 2 ? 60 + (i * 37) % 180 : W - 60 - (i * 41) % 180;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 54); ctx.stroke();
    }
  }
  drawHud(ctx, state);
  drawCountdown(ctx, state);
  drawFinish(ctx, state);
}
