"use strict";
/* INCURSION LINE — main state, flight model, menus, career.
   12 sorties · 36 evacuation rings · 3 incursion fronts · 18 refits ·
   24 feats · 4 aircraft · 7 live gauges · per-surface damage. */
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const menuEl = document.getElementById("menu");
const hudEl = document.getElementById("hud");
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
function loadCareer() {
  const base = { salvage: 260, unlocked: 1, done: [], refits: {}, feats: {}, flown: [], totalSalvage: 0,
    greased: 0, clean: 0, lowSlow: 0, rank: 0 };
  try {
    const raw = localStorage.getItem("incursion-line-v1");
    if (raw) return Object.assign(base, JSON.parse(raw));
  } catch (e) { /* private mode */ }
  return base;
}
const G = {
  state: "menu", view: "chase", sortie: 0, aircraft: 0, career: loadCareer(),
  plane: null, rings: [], ringIndex: 0, debris: [], particles: [],
  damage: { lw: 100, rw: 100, en: 100, ta: 100, hu: 100 },
  input: { pitch: 0, roll: 0, yaw: 0, thr: 0 },
  timeLeft: 240, score: 0, tiltNow: 0, spike: 0, spikeTimer: 26, diverted: false, pushed: false,
  debrisNear: false, shake: 0, toast: "", toastUntil: 0, frozen: false, elapsed: 0,
  result: null, menuPage: "title", mouse: { x: 0, y: 0, active: 0 }
};
function saveCareer() {
  try { localStorage.setItem("incursion-line-v1", JSON.stringify(G.career)); } catch (e) { /* ignore */ }
}
function refitLevel(key) { return G.career.refits[key] || 0; }
function mods() {
  const ac = AIRCRAFT[G.aircraft];
  return {
    thrust: ac.speed * (1 + [0, 0.06, 0.13, 0.22][refitLevel("engine")]),
    roll: ac.turn * (1 + [0, 0.08, 0.16, 0.25][refitLevel("wing")]),
    hull: ac.hull * (1 + [0, 0.20, 0.45, 0.75][refitLevel("armor")]),
    fuel: ac.fuel * (1 + [0, 0.25, 0.55, 0.90][refitLevel("tank")]),
    tiltCut: [0, 0.25, 0.45, 0.65][refitLevel("gyro")],
    gearKind: refitLevel("gear")
  };
}
function awardFeat(i) {
  if (G.career.feats[i]) return;
  G.career.feats[i] = 1;
  G.toast = "★ FEAT — " + FEATS[i][0].toUpperCase();
  G.toastUntil = performance.now() + 3400;
  AudioSys.good(); saveCareer();
}
function startSortie(idx) {
  G.sortie = idx;
  const so = SORTIES[idx], m = mods();
  G.rings = ringLayout(idx); G.ringIndex = 0;
  G.debris = []; G.particles = []; G.score = 0; G.elapsed = 0;
  G.timeLeft = so.time; G.spike = 0; G.spikeTimer = 20 + idx * 2;
  G.diverted = false; G.pushed = false; G.result = null; G.shake = 0;
  G.damage = { lw: 100, rw: 100, en: 100, ta: 100, hu: 100 };
  const fuelStart = idx === 10 ? 52 : 100;
  G.plane = {
    x: G.rings[0].x * 0.35, y: 215, z: -980, heading: 0, pitch: 0.02, roll: 0,
    speed: 64, vy: 0, throttle: 0.62, fuel: fuelStart * Math.min(1.6, m.fuel), gear: 0, stalled: false, landed: false
  };
  if (!G.career.flown.includes(G.aircraft)) G.career.flown.push(G.aircraft);
  if (G.career.flown.length >= 4) awardFeat(19);
  G.state = "fly";
  menuEl.innerHTML = ""; hudEl.classList.remove("hidden");
  AudioSys.init();
  G.toast = "SORTIE " + (idx + 1) + " — " + so.name.toUpperCase() + " · cargo: " + so.cargo;
  G.toastUntil = performance.now() + 4200;
  saveCareer();
}
function endSortie(win, reason) {
  if (G.state !== "fly") return;
  G.state = "debrief";
  const so = SORTIES[G.sortie];
  const ringsDone = G.rings.filter(r => r.done).length;
  const dmg = 100 - (G.damage.lw + G.damage.rw + G.damage.en + G.damage.ta + G.damage.hu) / 5;
  let earned = 0;
  if (win) {
    earned = Math.round(140 + ringsDone * 70 + Math.max(0, G.timeLeft) * 0.9 + G.plane.fuel * 1.6 - dmg * 2.2 + so.front * 90);
    earned = Math.max(60, earned);
    if (!G.career.done.includes(G.sortie)) G.career.done.push(G.sortie);
    G.career.unlocked = Math.max(G.career.unlocked, Math.min(12, G.sortie + 2));
    if (dmg < 1) { G.career.clean++; awardFeat(1); if (G.career.clean >= 3) awardFeat(23); }
    if (ringsDone === G.rings.length) awardFeat(5);
    if (so.front === 1) awardFeat(6);
    if (so.front === 2) awardFeat(7);
    if (G.sortie === 11) awardFeat(8);
    if (G.plane.fuel < 8) awardFeat(4);
    if (G.diverted) awardFeat(12);
    if (G.pushed) awardFeat(13);
    if (G.view === "cockpit") awardFeat(14);
    if (G.career.done.length >= 6) awardFeat(20);
    const fronts = new Set(G.career.done.map(i => SORTIES[i].front));
    if (fronts.size >= 3) awardFeat(21);
    AudioSys.good();
  } else AudioSys.bad();
  G.career.salvage += earned; G.career.totalSalvage += earned;
  if (G.career.totalSalvage >= 1000) awardFeat(15);
  if (G.career.totalSalvage >= 4000) awardFeat(16);
  G.career.rank = clamp(Math.floor(G.career.done.length / 1.6) + (G.career.totalSalvage > 3000 ? 1 : 0), 0, 7);
  G.result = { win, reason, earned, ringsDone, dmg: Math.round(dmg), time: Math.round(G.elapsed) };
  saveCareer();
  showDebrief();
}
function hurt(surface, amount, why) {
  const m = mods();
  G.damage[surface] = clamp(G.damage[surface] - amount / m.hull, 0, 100);
  G.shake = Math.min(9, 3 + amount * 0.14);
  AudioSys.hit();
  G.toast = why; G.toastUntil = performance.now() + 2600;
  burst(G.plane.x, G.plane.y, G.plane.z, "#ffb03a", 16, 22);
  if (G.damage.hu <= 0 || G.damage.en <= 0) endSortie(false, "The airframe gave up under the incursion. Port Saffron keeps a light on for you.");
  if ((G.damage.lw <= 0 || G.damage.rw <= 0) && G.plane.y > 40) endSortie(false, "A wing folded in the tilted gravity. The rings go dark behind you.");
}
function burst(x, y, z, color, n, spd) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.5) * 2;
    G.particles.push({ x, y, z, vx: Math.cos(a) * spd * Math.random(), vy: e * spd * 0.7, vz: Math.sin(a) * spd * Math.random(),
      age: 0, life: 0.7 + Math.random() * 0.9, size: 2.6 + Math.random() * 3.4, color });
  }
}
const keys = {};
addEventListener("keydown", e => {
  const k = e.key.toLowerCase();
  keys[k] = true;
  if ([" ", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) e.preventDefault();
  AudioSys.init();
  if (G.state === "fly") {
    if (k === "c") G.view = G.view === "chase" ? "cockpit" : "chase";
    if (k === "g") G.plane.gearTarget = G.plane.gear > 0.5 ? 0 : 1;
    if (k === "p" || k === "escape") { G.state = "pause"; showPause(); }
    if (k === "r") startSortie(G.sortie);
    if (k === "x" && G.spike > 0) divert();
    if (k === "z" && G.spike > 0) pushThrough();
    if (k === "m") AudioSys.muted = !AudioSys.muted;
  } else if (G.state === "pause" && (k === "p" || k === "escape")) resume();
});
addEventListener("keyup", e => { keys[e.key.toLowerCase()] = false; });
canvas.addEventListener("mousemove", e => {
  const r = canvas.getBoundingClientRect();
  G.mouse.x = ((e.clientX - r.left) / r.width - 0.5) * 2;
  G.mouse.y = ((e.clientY - r.top) / r.height - 0.5) * 2;
  G.mouse.active = performance.now();
});
canvas.addEventListener("mousedown", () => AudioSys.init());
function divert() {
  G.diverted = true; G.spike = 0; G.score = Math.max(0, G.score - 40);
  G.toast = "DIVERTED — wide of the spike, −40 salvage, still flying";
  G.toastUntil = performance.now() + 3200;
  const ring = G.rings[G.ringIndex];
  if (ring) G.plane.heading += (ring.x > G.plane.x ? -0.5 : 0.5);
}
function pushThrough() {
  G.pushed = true; G.spike = 0; G.score += 90;
  G.toast = "PUSHED THROUGH THE SPIKE — +90 salvage, airframe groaning";
  G.toastUntil = performance.now() + 3200;
  hurt(Math.random() < 0.5 ? "lw" : "rw", 7 + SORTIES[G.sortie].front * 4, G.toast);
}
function readInput(dt) {
  const inp = G.input;
  if (G.autopilot) return autopilot(dt);
  inp.pitch = (keys["w"] || keys["arrowup"] ? 1 : 0) - (keys["s"] || keys["arrowdown"] ? 1 : 0);
  inp.roll = (keys["d"] || keys["arrowright"] ? 1 : 0) - (keys["a"] || keys["arrowleft"] ? 1 : 0);
  inp.yaw = (keys["e"] ? 1 : 0) - (keys["q"] ? 1 : 0);
  if (performance.now() - G.mouse.active < 2600 && Math.abs(G.mouse.x) > 0.14) inp.roll = clamp(G.mouse.x * 1.5, -1, 1);
  if (performance.now() - G.mouse.active < 2600 && Math.abs(G.mouse.y) > 0.16) inp.pitch = clamp(-G.mouse.y * 1.4, -1, 1);
  if (keys["shift"]) G.plane.throttle = clamp(G.plane.throttle + dt * 0.55, 0, 1);
  if (keys["control"]) G.plane.throttle = clamp(G.plane.throttle - dt * 0.55, 0, 1);
  if (keys["b"]) G.plane.brake = true; else G.plane.brake = false;
}
function autopilot(dt) {
  /* Flies with the same input channels a human uses. Screenshot/demo mode only. */
  const pl = G.plane, R = WORLD.RUNWAY;
  const ring = G.rings[G.ringIndex];
  let target = ring;
  if (!target) {
    if (pl.z > R.z0 - 650 && Math.abs(pl.x - R.x) > 130 && pl.y > 24) G.goAround = true;
    if (G.goAround && pl.z < R.z0 - 680) G.goAround = false;
    if (G.goAround || pl.z > R.z1 + 120) target = { x: -260, y: 195, z: R.z0 - 760 };  /* go around, rejoin final */
    else {
      const distThr = Math.max(0, R.z0 - pl.z);
      target = { x: R.x, y: clamp(distThr * 0.085, 10, 130), z: clamp(pl.z + 300, R.z0 - 620, R.z0 + 340) };
    }
  }
  const dx = target.x - pl.x, dz = target.z - pl.z, dy = target.y - pl.y;
  let dh = Math.atan2(dx, dz) - pl.heading;
  while (dh > Math.PI) dh -= Math.PI * 2;
  while (dh < -Math.PI) dh += Math.PI * 2;
  G.input.roll = clamp(dh * 1.9, -1, 1);
  G.input.yaw = clamp(dh * 0.7, -1, 1);
  const wantPitch = clamp(Math.atan2(dy, Math.max(60, Math.hypot(dx, dz))) * 1.5, -0.34, 0.30);
  G.input.pitch = clamp((wantPitch - pl.pitch) * 3.2, -1, 1);
  const wantSpeed = ring ? 70 : clamp(38 + Math.max(0, R.z0 - pl.z) * 0.022, 40, 62);
  pl.throttle = clamp(pl.throttle + clamp((wantSpeed - pl.speed) * 0.02, -dt * 0.7, dt * 0.7), 0.08, 1);
  pl.brake = !ring && pl.y < 8;
  if (!ring && Math.hypot(dx, dz) < 900) pl.gearTarget = 1;
}
function step(dt) {
  if (G.state !== "fly") return;
  const pl = G.plane, so = SORTIES[G.sortie], m = mods();
  G.elapsed += dt; G.timeLeft -= dt;
  if (G.timeLeft <= 0) return endSortie(false, "The evacuation window closed. The last light over Saffron goes out.");
  readInput(dt);
  const inp = G.input;
  /* gravity tilt: a slow lean, plus spikes the pilot must answer */
  G.spikeTimer -= dt;
  if (G.spikeTimer <= 0 && G.spike <= 0) { G.spike = 7; G.spikeTimer = 34 - so.front * 6; AudioSys.warn(); }
  if (G.spike > 0) { G.spike -= dt; if (Math.random() < dt * 2.2) AudioSys.warn(); }
  const spikeAmp = G.spike > 0 ? 9 + so.front * 4 : 0;
  G.tiltNow = (Math.sin(G.elapsed * 0.23 + G.sortie) * so.tilt + Math.sin(G.elapsed * 0.9) * spikeAmp) * (1 - m.tiltCut);
  /* flight model */
  const wingHurt = (200 - G.damage.lw - G.damage.rw) / 200;
  pl.roll = lerp(pl.roll, inp.roll * 1.02 + G.tiltNow * 0.011, 1 - Math.exp(-dt * 3.4));
  pl.pitch = lerp(pl.pitch, inp.pitch * 0.42 - (pl.stalled ? 0.30 : 0), 1 - Math.exp(-dt * 2.6));
  const turnRate = Math.sin(pl.roll) * 0.62 * m.roll * (1 - wingHurt * 0.45) + inp.yaw * 0.16;
  pl.heading += turnRate * dt;
  const thrust = pl.fuel > 0 ? pl.throttle * 30 * m.thrust * (G.damage.en / 100 * 0.55 + 0.45) : 0;
  const drag = 0.0038 * pl.speed * pl.speed + Math.abs(pl.roll) * 4.5 + (pl.gear > 0.5 ? 2.6 : 0) + (pl.brake ? 15 : 0);
  pl.speed = clamp(pl.speed + (thrust - drag - Math.sin(pl.pitch) * 22) * dt, 0, 112);
  pl.stalled = pl.speed < 27 && pl.y > 6;
  if (pl.stalled) pl.pitch = lerp(pl.pitch, -0.34, dt * 1.6);
  const liftSink = pl.speed < 34 ? (34 - pl.speed) * 0.55 : 0;
  pl.vy = Math.sin(pl.pitch) * pl.speed - liftSink - (G.damage.ta < 40 ? 2.2 : 0);
  const prev = { x: pl.x, y: pl.y, z: pl.z };
  const windX = Math.sin(G.elapsed * 0.31) * so.wind + G.tiltNow * 0.85;
  pl.x += (Math.sin(pl.heading) * Math.cos(pl.pitch) * pl.speed + windX) * dt;
  pl.z += Math.cos(pl.heading) * Math.cos(pl.pitch) * pl.speed * dt;
  pl.y += pl.vy * dt;
  if (pl.gearTarget !== undefined) pl.gear = clamp(pl.gear + Math.sign(pl.gearTarget - pl.gear) * dt * 0.8, 0, 1);
  if (pl.fuel > 0) pl.fuel = Math.max(0, pl.fuel - dt * (0.11 + pl.throttle * 0.36) / m.fuel);
  if (pl.speed * 1.94 > 190) awardFeat(9);
  if (pl.y < 60 && pl.y > 8) { G.career.lowSlow += dt; if (G.career.lowSlow > 10) awardFeat(10); }
  /* bounds: the incursion wall turns you back */
  const bd = Math.hypot(pl.x, pl.z);
  if (bd > WORLD.BOUND) {
    pl.heading += dt * 1.1;
    G.toast = "INCURSION WALL — turn back to Port Saffron";
    G.toastUntil = performance.now() + 1800;
  }
  pl.y = Math.min(pl.y, 760);
  /* rings */
  const ring = G.rings[G.ringIndex];
  if (ring) {
    const crossed = prev.z < ring.z && pl.z >= ring.z;
    const near = Math.hypot(pl.x - ring.x, pl.y - ring.y, pl.z - ring.z) < ring.r * 0.72;
    if (near || (crossed && Math.hypot(pl.x - ring.x, pl.y - ring.y) < ring.r)) {
      ring.done = true; G.ringIndex++; G.score += 120; G.timeLeft += 14;
      awardFeat(0); AudioSys.ring();
      burst(ring.x, ring.y, ring.z, "#57e6c9", 42, 34);
      G.toast = "EVAC RING " + G.ringIndex + "/" + G.rings.length + " THREADED · +120 salvage · +14s";
      G.toastUntil = performance.now() + 3000;
      if (G.ringIndex >= G.rings.length) {
        G.toast = "ALL RINGS CLEAR — bring her home to the harbour strip";
        G.toastUntil = performance.now() + 4200;
      }
    } else if (crossed && pl.z > ring.z + 130) {
      G.toast = "Ring missed — circle back, the lane is still open";
      G.toastUntil = performance.now() + 2800;
    }
  }
  /* debris rain */
  G.debrisNear = false;
  const wantDebris = so.debris * 3;
  if (G.debris.length < wantDebris && Math.random() < dt * (2 + so.debris)) {
    G.debris.push({
      x: pl.x + (Math.random() - 0.5) * 720, y: pl.y + 190 + Math.random() * 260,
      z: pl.z + 260 + Math.random() * 760,
      vx: -6 - Math.random() * 14, vy: -46 - Math.random() * 40, vz: -8 + Math.random() * 16,
      r: 3.5 + Math.random() * 6.5, spin: Math.random() * 7, seed: Math.random() * 9
    });
  }
  for (const d of G.debris) {
    d.x += (d.vx + G.tiltNow * 1.4) * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.spin += dt * 2.4;
    const dist = Math.hypot(d.x - pl.x, d.y - pl.y, d.z - pl.z);
    if (dist < 150 && d.y > pl.y) G.debrisNear = true;
    if (dist < d.r + 7) {
      d.y = -50;
      const surf = ["lw", "rw", "en", "ta", "hu"][(Math.random() * 5) | 0];
      hurt(surf, 9 + Math.random() * 13, "DEBRIS STRIKE — " + surf.toUpperCase() + " surface torn");
      if (G.state !== "fly") return;
    }
  }
  G.debris = G.debris.filter(d => d.y > -20 && Math.hypot(d.x - pl.x, d.z - pl.z) < 2400);
  /* buildings */
  for (const b of WORLD.towers) {
    if (Math.abs(b.x - pl.x) < b.w / 2 + 30 && Math.abs(b.z - pl.z) < b.d / 2 + 30 && pl.y < b.h + 26) awardFeat(11);
    if (Math.abs(b.x - pl.x) < b.w / 2 + 4 && Math.abs(b.z - pl.z) < b.d / 2 + 4 && pl.y < b.h) {
      return endSortie(false, "You clipped a Saffron tower at " + Math.round(pl.speed * 1.94) + " kt. The city mourns its pilot.");
    }
  }
  /* ground contact */
  const R = WORLD.RUNWAY;
  const onStrip = Math.abs(pl.x - R.x) < R.w / 2 + 7 && pl.z > R.z0 - 30 && pl.z < R.z1 + 60;
  if (pl.y <= 2.2) {
    pl.y = 2.2;
    const sink = -pl.vy;
    if (onStrip && pl.gear > 0.85 && sink < 7.5 - m.gearKind * -0.9 && pl.speed < 62 && Math.abs(pl.roll) < 0.42) {
      if (!pl.landed) {
        pl.landed = true;
        if (sink < 2) { G.career.greased++; awardFeat(3); if (G.career.greased >= 3) awardFeat(22); }
        G.toast = "TOUCHDOWN · sink " + sink.toFixed(1) + " m/s — brake with B";
        G.toastUntil = performance.now() + 3600;
        burst(pl.x, 3, pl.z, "#ffd9a8", 26, 16);
        if (G.ringIndex < G.rings.length) {
          G.toast = "Down safe, but the rings still burn — sortie incomplete";
          G.toastUntil = performance.now() + 3600;
        }
      }
      pl.pitch = lerp(pl.pitch, 0, dt * 4); pl.roll = lerp(pl.roll, 0, dt * 4);
      pl.speed = Math.max(0, pl.speed - dt * (pl.brake ? 26 + m.gearKind * 9 : 7));
      if (pl.speed < 3) {
        if (G.ringIndex >= G.rings.length) return endSortie(true, "Rings threaded, cargo delivered, wheels on the harbour strip. Saffron lives another hour.");
        return endSortie(false, "You landed with evacuation rings still lit. The lane needed you in the sky.");
      }
      if (pl.z > R.z1 + 40) return endSortie(false, "You ran out of strip and into the harbour works.");
    } else if (pl.y <= 2.2 && pl.vy < 0) {
      if (onStrip && pl.gear <= 0.85) return endSortie(false, "Belly landing on the strip — gear was up. She will not fly again.");
      if (sink >= 7.5) return endSortie(false, "You arrived at " + sink.toFixed(1) + " m/s sink. The strip could not forgive that.");
      return endSortie(false, "Down outside the strip, among the docks and cranes of Port Saffron.");
    }
  }
  /* particles */
  for (const p of G.particles) {
    p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy -= 9 * dt;
  }
  G.particles = G.particles.filter(p => p.age < p.life);
  if (G.damage.en < 45 && Math.random() < dt * 22)
    G.particles.push({ x: pl.x, y: pl.y, z: pl.z, vx: -Math.sin(pl.heading) * 18, vy: 3, vz: -Math.cos(pl.heading) * 18,
      age: 0, life: 1.1, size: 4.5, color: G.damage.en < 25 ? "#ff7a1a" : "#4a3428" });
  G.shake = Math.max(0, G.shake - dt * 14);
  AudioSys.update(pl.throttle, pl.speed, true);
}
function resume() { G.state = "fly"; menuEl.innerHTML = ""; hudEl.classList.remove("hidden"); }
function countsHtml() {
  return '<div class="counts"><span>12 SORTIES</span><span>36 EVAC RINGS</span><span>3 INCURSION FRONTS</span>' +
    '<span>18 REFITS</span><span>24 FEATS</span><span class="alt">4 AIRCRAFT</span><span class="alt">7 LIVE GAUGES</span>' +
    '<span class="alt">PER-SURFACE DAMAGE</span></div>';
}
function careerLine() {
  const c = G.career;
  return '<div class="stats"><span>Rank <b>' + RANKS[c.rank] + '</b></span><span>Salvage <b>' + Math.round(c.salvage) +
    '</b></span><span>Sorties cleared <b>' + c.done.length + '/12</b></span><span>Feats <b>' +
    Object.keys(c.feats).length + '/24</b></span><span>Refits owned <b>' +
    Object.values(c.refits).reduce((a, b) => a + b, 0) + '/18</b></span></div>';
}
function showTitle() {
  G.state = "menu"; hudEl.classList.add("hidden");
  const c = G.career;
  let sorties = "";
  SORTIES.forEach((so, i) => {
    const locked = i >= c.unlocked, done = c.done.includes(i);
    sorties += '<button class="sortie' + (done ? " done" : "") + (locked ? " locked" : "") + '" data-sortie="' + i + '">' +
      '<span class="tag">' + FRONTS[so.front].name + " · " + so.rings + " RINGS</span><b>" + (i + 1) + ". " + so.name + (done ? " ✓" : locked ? " 🔒" : "") +
      "</b><small>" + so.brief + "</small><small>Tilt " + so.tilt + "° · debris " + so.debris + " · wind " + so.wind + " · cargo: " + so.cargo + "</small></button>";
  });
  let planes = "";
  AIRCRAFT.forEach((ac, i) => {
    planes += '<button class="plane-card' + (i === G.aircraft ? " sel" : "") + '" data-plane="' + i + '"><b style="color:' + ac.color + '">' +
      ac.name + "</b><small>" + ac.desc + "</small><small>Speed " + ac.speed.toFixed(2) + " · Turn " + ac.turn.toFixed(2) +
      " · Hull " + ac.hull.toFixed(2) + " · Fuel " + ac.fuel.toFixed(2) + "</small></button>";
  });
  menuEl.innerHTML = '<div class="card"><h1>INCURSION <em>LINE</em></h1>' +
    '<p class="sub">Two planets are colliding over Port Saffron and the sky has turned the colour of a struck match. ' +
    'You fly the last rescue line: thread the evacuation rings through tilted gravity and falling stone, ' +
    'mind your fuel and your five airframe surfaces, then put her down on a harbour strip barely wider than your wingspan.</p>' +
    countsHtml() + careerLine() +
    '<h2>CHOOSE YOUR AIRCRAFT</h2><div class="grid">' + planes + "</div>" +
    '<h2>SORTIES — CLICK TO FLY</h2><div class="grid">' + sorties + "</div>" +
    '<div class="row"><button class="big" id="btn-fly">FLY SORTIE ' + Math.min(12, c.unlocked) + '</button>' +
    '<button class="ghost" id="btn-hangar">REFIT HANGAR (18)</button>' +
    '<button class="ghost" id="btn-feats">PILOT CAREER &amp; FEATS (24)</button></div>' +
    '<p class="sub">Controls: <b>W/S</b> pitch · <b>A/D</b> roll · <b>Q/E</b> rudder · <b>SHIFT/CTRL</b> throttle · <b>mouse</b> steer · ' +
    '<b>C</b> cockpit/chase · <b>G</b> gear · <b>B</b> brake · <b>X</b> divert / <b>Z</b> push in a gravity spike · <b>P</b> pause · <b>R</b> restart · <b>M</b> mute</p></div>';
  menuEl.querySelectorAll("[data-sortie]").forEach(el => el.onclick = () => {
    const i = +el.dataset.sortie;
    if (i < G.career.unlocked) startSortie(i);
  });
  menuEl.querySelectorAll("[data-plane]").forEach(el => el.onclick = () => { G.aircraft = +el.dataset.plane; showTitle(); });
  document.getElementById("btn-fly").onclick = () => startSortie(Math.min(11, G.career.unlocked - 1));
  document.getElementById("btn-hangar").onclick = showHangar;
  document.getElementById("btn-feats").onclick = showFeats;
}
function showHangar() {
  G.state = "menu"; hudEl.classList.add("hidden");
  let cells = "";
  for (const sys of REFIT_SYSTEMS) {
    const lvl = refitLevel(sys.key);
    sys.tiers.forEach((tier, ti) => {
      const owned = lvl > ti, next = lvl === ti;
      cells += '<button class="refit" data-refit="' + sys.key + ':' + ti + '"><span class="tag">' + sys.name.toUpperCase() +
        " TIER " + (ti + 1) + (owned ? " · FITTED ✓" : next ? " · " + REFIT_COST[ti] + " salvage" : " · locked") +
        "</span><b>" + tier + "</b><small>" + (owned ? "Bolted on. She flies different already." : next ? "Click to buy and fit before the next sortie." : "Fit the earlier tier first.") + "</small></button>";
    });
  }
  menuEl.innerHTML = '<div class="card"><h1>REFIT <em>HANGAR</em></h1>' +
    '<p class="sub">Eighteen refits across six systems. Every one changes the flight model — thrust, roll, hull, fuel, gravity compensation, landing manners. ' +
    'The gyro line is how you argue with a tilted planet.</p>' + countsHtml() + careerLine() +
    '<h2>ALL 18 REFITS</h2><div class="grid" style="grid-template-columns:repeat(6,1fr)">' + cells + "</div>" +
    '<div class="row"><button class="big" id="btn-back">BACK TO SORTIES</button></div></div>';
  menuEl.querySelectorAll("[data-refit]").forEach(el => el.onclick = () => {
    const [key, ti] = el.dataset.refit.split(":"); const tier = +ti;
    if (refitLevel(key) === tier && G.career.salvage >= REFIT_COST[tier]) {
      G.career.salvage -= REFIT_COST[tier];
      G.career.refits[key] = tier + 1;
      const owned = Object.values(G.career.refits).reduce((a, b) => a + b, 0);
      if (owned >= 9) awardFeat(17);
      if (owned >= 18) awardFeat(18);
      saveCareer(); AudioSys.init(); AudioSys.good();
    }
    showHangar();
  });
  document.getElementById("btn-back").onclick = showTitle;
}
function showFeats() {
  G.state = "menu"; hudEl.classList.add("hidden");
  let cells = "";
  FEATS.forEach(([name, desc], i) => {
    const got = !!G.career.feats[i];
    cells += '<div class="feat' + (got ? " got" : "") + '"><b>' + (got ? "★ " : "☆ ") + name + "</b><small>" + desc + "</small></div>";
  });
  let log = "";
  SORTIES.forEach((so, i) => {
    log += "<tr><td>" + (i + 1) + "</td><td>" + so.name + "</td><td>" + FRONTS[so.front].name + "</td><td>" +
      (G.career.done.includes(i) ? "CLEARED ✓" : i < G.career.unlocked ? "open" : "locked") + "</td></tr>";
  });
  menuEl.innerHTML = '<div class="card"><h1>PILOT <em>CAREER</em></h1>' +
    '<p class="sub">Rank ladder: ' + RANKS.join(" → ") + '. The logbook of Port Saffron remembers every ring.</p>' +
    countsHtml() + careerLine() + '<h2>24 FEATS</h2><div class="grid">' + cells + "</div>" +
    '<h2>LOGBOOK — 12 SORTIES</h2><table><tr><th>#</th><th>SORTIE</th><th>FRONT</th><th>STATUS</th></tr>' + log + "</table>" +
    '<div class="row"><button class="big" id="btn-back">BACK TO SORTIES</button></div></div>';
  document.getElementById("btn-back").onclick = showTitle;
}
function showPause() {
  hudEl.classList.add("hidden");
  menuEl.innerHTML = '<div class="card" style="width:min(640px,94vw)"><h1>PAUSED</h1>' +
    '<p class="sub">The planets wait for no one — but they will wait for you, briefly.</p>' + careerLine() +
    '<div class="row"><button class="big" id="btn-resume">RESUME</button>' +
    '<button class="ghost" id="btn-restart">RESTART SORTIE</button>' +
    '<button class="ghost" id="btn-quit">ABANDON TO MENU</button></div></div>';
  document.getElementById("btn-resume").onclick = resume;
  document.getElementById("btn-restart").onclick = () => startSortie(G.sortie);
  document.getElementById("btn-quit").onclick = showTitle;
}
function showDebrief() {
  hudEl.classList.add("hidden");
  const r = G.result, so = SORTIES[G.sortie];
  menuEl.innerHTML = '<div class="card" style="width:min(760px,94vw)"><h1>' + (r.win ? "SORTIE <em>CLEAR</em>" : "SORTIE <em>LOST</em>") + "</h1>" +
    '<p class="sub">' + r.reason + "</p>" + countsHtml() +
    "<table><tr><th>DEBRIEF</th><th>" + so.name.toUpperCase() + "</th></tr>" +
    "<tr><td>Evac rings threaded</td><td><b>" + r.ringsDone + "/" + G.rings.length + "</b></td></tr>" +
    "<tr><td>Airframe damage</td><td><b>" + r.dmg + "%</b> (L wing " + Math.round(G.damage.lw) + " · R wing " + Math.round(G.damage.rw) +
    " · engine " + Math.round(G.damage.en) + " · tail " + Math.round(G.damage.ta) + " · hull " + Math.round(G.damage.hu) + ")</td></tr>" +
    "<tr><td>Fuel remaining</td><td><b>" + Math.max(0, Math.round(G.plane.fuel)) + "%</b></td></tr>" +
    "<tr><td>Time in the incursion</td><td><b>" + r.time + "s</b></td></tr>" +
    "<tr><td>Salvage earned</td><td><b>+" + r.earned + "</b></td></tr></table>" + careerLine() +
    '<div class="row">' + (r.win && G.sortie < 11 ? '<button class="big" id="btn-next">NEXT SORTIE</button>' : "") +
    '<button class="big" id="btn-again">' + (r.win ? "FLY IT AGAIN" : "TRY AGAIN") + "</button>" +
    '<button class="ghost" id="btn-hangar2">REFIT HANGAR</button>' +
    '<button class="ghost" id="btn-menu">ALL SORTIES</button></div></div>';
  const next = document.getElementById("btn-next");
  if (next) next.onclick = () => startSortie(G.sortie + 1);
  document.getElementById("btn-again").onclick = () => startSortie(G.sortie);
  document.getElementById("btn-hangar2").onclick = showHangar;
  document.getElementById("btn-menu").onclick = showTitle;
}
/* ---- boot, loop, screenshot mode (real simulation, autopilot on the same inputs) ---- */
function resize() {
  canvas.width = Math.min(1600, innerWidth);
  canvas.height = Math.min(1000, innerHeight);
}
addEventListener("resize", resize);
const params = new URLSearchParams(location.search);
const shot = params.get("shot");
let lastNow = performance.now(), simT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - lastNow) / 1000, 0, 0.05);
  lastNow = now;
  if (!G.frozen) {
    simT += dt;
    if (G.state === "fly") step(dt);
    else if (G.state === "menu" && !G.plane) {
      /* living menu backdrop: the city under the planets, slow orbit */
      G.sortie = 8; G.rings = ringLayout(8); G.ringIndex = 0; G.debris = []; G.particles = [];
      G.plane = { x: 0, y: 260, z: -700, heading: 0.12, pitch: 0, roll: 0.08, speed: 60, vy: 0, throttle: 0.6, fuel: 88, gear: 0, stalled: false };
      G.damage = { lw: 100, rw: 100, en: 100, ta: 100, hu: 100 }; G.tiltNow = 6;
    }
    if (G.state === "menu" && G.plane) {
      G.plane.heading = 0.12 + Math.sin(simT * 0.05) * 0.16;
      G.plane.x = Math.sin(simT * 0.045) * 180;
      G.plane.y = 260 + Math.sin(simT * 0.11) * 26;
    }
  }
  if (G.plane) Render.draw(ctx, G, simT);
  if (G.state === "fly") {
    Hud.update(G);
    document.getElementById("keys").style.opacity = G.elapsed > 16 ? "0" : "1";
    if (performance.now() < G.toastUntil && G.toast)
      document.getElementById("objective").textContent = G.toast;
  }
}
function runShot(n) {
  canvas.width = 1280; canvas.height = 720;
  G.autopilot = true;
  const flySteps = (seconds, until) => {
    const steps = Math.round(seconds * 60);
    for (let i = 0; i < steps && G.state === "fly"; i++) {
      simT += 1 / 60; step(1 / 60);
      if (until && until()) break;
    }
  };
  if (n === "1") {          /* chase: threading a ring under the planets, Front III */
    startSortie(11); G.view = "chase";
    flySteps(30, () => G.ringIndex >= 1 && Math.hypot(G.rings[1].x - G.plane.x, G.rings[1].z - G.plane.z) < 430);
  } else if (n === "2") {   /* cockpit: approach under the planets, strip below */
    startSortie(11); G.view = "cockpit";
    flySteps(40, () => G.ringIndex >= 1 &&
      Math.hypot(G.rings[1].x - G.plane.x, G.rings[1].z - G.plane.z) < 520);
  } else if (n === "3") {   /* hangar: all 18 refits over the living city */
    G.career.salvage = 1450; G.career.done = [0, 1, 2, 3, 4]; G.career.unlocked = 6;
    G.career.refits = { engine: 2, wing: 1, armor: 1, tank: 1, gyro: 1 };
    G.career.feats = { 0: 1, 3: 1, 5: 1, 6: 1, 9: 1, 15: 1 };
    G.career.rank = 3; G.career.totalSalvage = 2100;
    showHangar();
    simT = 14;
    G.sortie = 8; G.rings = ringLayout(8); G.ringIndex = 0; G.debris = []; G.particles = [];
    G.plane = { x: -60, y: 270, z: -720, heading: 0.10, pitch: 0, roll: 0.10, speed: 62, vy: 0, throttle: 0.62, fuel: 84, gear: 0, stalled: false };
    G.damage = { lw: 100, rw: 100, en: 100, ta: 100, hu: 100 }; G.tiltNow = 7;
  } else {                  /* debris + gravity spike, Front III finale, Swift Dart */
    G.aircraft = 2; startSortie(11); G.view = "chase";
    flySteps(16, () => G.ringIndex >= 1);
    G.spike = 7; G.spikeTimer = 99;
    flySteps(2.4);
  }
  G.frozen = true;
  if (G.plane) Render.draw(ctx, G, simT);
  if (G.state === "fly") {
    Hud.update(G);
    if (G.toast) document.getElementById("objective").textContent = G.toast;
  }
  window.__shotReady = true;
  document.title = "SHOT READY " + n;
}
if (shot) runShot(shot);
else { resize(); showTitle(); }
requestAnimationFrame(frame);
