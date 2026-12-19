"use strict";
/* Port Saffron: a dense coastal city under the incursion. Deterministic layout. */
const WORLD = (() => {
  let s = 20261219;
  const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  const buildings = [], towers = [], cranes = [], ships = [], lamps = [], tanks = [], stacks = [], trees = [];
  const RUNWAY = { x: 240, z0: 620, z1: 1500, w: 34 };
  const palette = ["#8a4a22", "#9c5526", "#7a3c1c", "#a85f2a", "#8f4a20", "#7c4526", "#9c5a2c"];
  const roofs = ["#c47434", "#d98a42", "#b4642c", "#cc7c3a"];
  for (let gx = -15; gx <= 16; gx++) for (let gz = -18; gz <= 19; gz++) {
    const x = gx * 68 + (rnd() - 0.5) * 14, z = gz * 80 + (rnd() - 0.5) * 18;
    if (x < -430) continue;                       /* the bay */
    if (Math.abs(x - RUNWAY.x) < 82 && z > RUNWAY.z0 - 160) continue;  /* strip clearway */
    if (Math.abs(x) < 38) continue;               /* grand avenue */
    if (rnd() < 0.07) { trees.push({ x, z, h: 9 + rnd() * 8 }); continue; }
    const downtown = Math.max(0, 1 - Math.hypot(x - 60, z + 60) / 720);
    const h = 14 + rnd() * 30 + downtown * downtown * 88 * rnd();
    const w = 26 + rnd() * 30, d = 26 + rnd() * 30;
    const b = { x, z, w, d, h, c: palette[(rnd() * palette.length) | 0], roof: roofs[(rnd() * roofs.length) | 0], seed: rnd() * 1000 };
    buildings.push(b);
    if (h > 95) towers.push(b);
  }
  for (let i = 0; i < 9; i++) cranes.push({ x: -395 + rnd() * 40, z: -1150 + i * 285 + rnd() * 70, h: 74 + rnd() * 30, arm: 62 + rnd() * 26, dir: rnd() < 0.5 ? 1 : -1 });
  for (let i = 0; i < 7; i++) ships.push({ x: -560 - rnd() * 420, z: -1300 + i * 430 + rnd() * 160, len: 120 + rnd() * 90, hue: rnd() });
  for (let i = 0; i < 12; i++) tanks.push({ x: 640 + (i % 4) * 74, z: -980 + ((i / 4) | 0) * 96, r: 26, h: 30 + rnd() * 14 });
  for (let i = 0; i < 8; i++) stacks.push({ x: 760 + rnd() * 160, z: -1250 + i * 150, h: 95 + rnd() * 60 });
  for (let z = -1450; z <= 1550; z += 58) { lamps.push({ x: -34, z }); lamps.push({ x: 34, z: z + 29 }); }
  for (let x = -400; x <= 950; x += 64) lamps.push({ x, z: 452 });
  const hills = [];
  for (let i = 0; i < 46; i++) hills.push({ a: (i / 46) * Math.PI * 2, r: 2900 + rnd() * 800, h: 95 + rnd() * 150, w: 560 + rnd() * 640 });
  return { buildings, towers, cranes, ships, lamps, tanks, stacks, trees, hills, RUNWAY, BOUND: 1750 };
})();
function groundHeight(x, z) {
  /* Flat harbour basin, rising rim hills far out so low flight has stakes. */
  const d = Math.hypot(x, z);
  if (d < 1500) return 0;
  return Math.min(240, (d - 1500) * 0.34);
}
