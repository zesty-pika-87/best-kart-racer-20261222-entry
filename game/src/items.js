// The four Arus Kart items. Each reads before it hits: a chilli means
// boost, a shell means shield, ink means spin, a magnet means comeback.
export const ITEMS = {
  chilli: {
    id: "chilli", name: "CABAI TURBO", icon: "🌶", colour: "#ff4b33",
    blurb: "Boost api 2,2 detik",
  },
  shell: {
    id: "shell", name: "PERISAI KERANG", icon: "🐚", colour: "#37d0c4",
    blurb: "Kebal satu hit",
  },
  ink: {
    id: "ink", name: "TINTA GURITA", icon: "🦑", colour: "#8b5cf6",
    blurb: "Rival di depan spin sekali",
  },
  magnet: {
    id: "magnet", name: "MAGNET ARUS", icon: "🧲", colour: "#ffb020",
    blurb: "Tarik diri ke rival depan",
  },
};

// Comeback weighting: the further back you are, the stronger the draw.
// The leader mostly gets a shield; last place often gets the magnet.
export function drawItem(position, fieldSize, rand) {
  const back = fieldSize <= 1 ? 0 : (position - 1) / (fieldSize - 1);
  const weights = [
    ["chilli", 0.34 - back * 0.1],
    ["shell", 0.34 - back * 0.22],
    ["ink", 0.2 + back * 0.08],
    ["magnet", 0.04 + back * 0.34],
  ];
  let roll = rand();
  for (const [id, weight] of weights) {
    roll -= weight;
    if (roll <= 0) return id;
  }
  return "chilli";
}

export function itemLabel(id) {
  return id ? ITEMS[id].name : "—";
}
