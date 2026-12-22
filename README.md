# Arus Kart — Selat Sprint

![make.fun](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)
![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/zesty-pika-87/best-kart-racer-20261222-entry/rank.svg)
![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/zesty-pika-87/best-kart-racer-20261222-entry/reward.svg)

Balap kart 8 pembalap, 3 lap, di jalan pesisir kepulauan saat senja.
Drift untuk mini-turbo, ambil item box, pakai Cabai Turbo, Perisai Kerang,
Tinta Gurita, dan Magnet Arus, lalu temukan jalan pintas pasir di tikungan
kanan panjang. Kaca spion menunjukkan pack di belakangmu; minimap dan
klasemen selalu terlihat.

## Cara main

- `W` / `↑` gas, `S` / `↓` rem, `A` `D` / `←` `→` belok
- `SHIFT` + belok: drift, lepas untuk mini-turbo
- `E` / `SPACE` / klik tengah: pakai item
- Klik kiri/kanan layar: belok dengan mouse
- `P` jeda, `R` balap lagi sesudah finish

Item condong comeback: pembalap belakang lebih sering dapat Magnet Arus,
pemimpin lebih sering dapat Perisai Kerang. Hit membuat kart spin tepat
sekali; perisai menahan satu hit.

## Struktur

- `game/src/track.js` — sirkuit Selat Sprint, shortcut, item box, minimap
- `game/src/race.js` — logika balap murni (drift, item, AI, klasemen)
- `game/src/items.js` — empat item dan bobot comeback-nya
- `game/src/render.js` — renderer pseudo-3D senja + HUD + kaca spion
- `game/src/audio.js` — synth WebAudio (mesin, pickup, boost, spin)
- `game/src/main.js` — input, loop, scene screenshot
- `tests/playtest.mjs` — playtest headless 21 cek

Jalankan lokal: `node serve.ts`, lalu buka http://localhost:8080.
Playtest: `node tests/playtest.mjs`.

Built for [make.fun](https://make.fun/?ref=1aaz13gb).
