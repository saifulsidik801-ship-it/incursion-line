"use strict";
/* Software 3D projection on Canvas2D: dense city, colliding planets, rings, debris.
   Chosen over a vendored engine for screenshot density and headless reliability:
   every pixel is deterministic, no GPU/swiftshader variance, no network assets. */
const Render = (() => {
  let W = 1280, H = 720, focal = 700, cam = null, basis = null;
  const V = {
    sub: (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }),
    dot: (a, b) => a.x * b.x + a.y * b.y + a.z * b.z,
    cross: (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x }),
    norm: a => { const l = Math.hypot(a.x, a.y, a.z) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; }
  };
  function makeBasis(heading, pitch, roll) {
    const f = { x: Math.sin(heading) * Math.cos(pitch), y: Math.sin(pitch), z: Math.cos(heading) * Math.cos(pitch) };
    let r = V.norm(V.cross(f, { x: 0, y: 1, z: 0 }));
    if (Math.abs(f.y) > 0.98) r = { x: Math.cos(heading), y: 0, z: -Math.sin(heading) };
    let u = V.cross(r, f);
    const cr = Math.cos(roll), sr = Math.sin(roll);
    const r2 = { x: r.x * cr + u.x * sr, y: r.y * cr + u.y * sr, z: r.z * cr + u.z * sr };
    const u2 = { x: u.x * cr - r.x * sr, y: u.y * cr - r.y * sr, z: u.z * cr - r.z * sr };
    return { f, r: r2, u: u2 };
  }
  function project(p) {
    const rel = V.sub(p, cam);
    const cz = V.dot(rel, basis.f);
    if (cz < 3) return null;
    const cx = V.dot(rel, basis.r), cy = V.dot(rel, basis.u);
    return { x: W / 2 + (cx / cz) * focal, y: H * 0.52 - (cy / cz) * focal, z: cz, s: focal / cz };
  }
  function projectDir(d) {
    const cz = V.dot(d, basis.f);
    if (cz < 0.05) return null;
    return { x: W / 2 + (V.dot(d, basis.r) / cz) * focal, y: H * 0.52 - (V.dot(d, basis.u) / cz) * focal, cz };
  }
  function poly(ctx, pts, fill, stroke, lw) {
    if (pts.some(p => !p)) return false;
    ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
    return true;
  }
  function line(ctx, a, b, color, lw) {
    if (!a || !b) return;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = color; ctx.lineWidth = lw || 1; ctx.stroke();
  }
  const stars = [], clouds = [], embers = [];
  { let s = 777; const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
    for (let i = 0; i < 240; i++) stars.push({ a: rnd() * Math.PI * 2, e: 0.12 + rnd() * 1.25, r: rnd() * 1.6 + 0.4, tw: rnd() * 9 });
    for (let i = 0; i < 60; i++) clouds.push({ x: (rnd() - 0.5) * 4200, y: 420 + rnd() * 520, z: (rnd() - 0.5) * 4200, w: 260 + rnd() * 560, seed: rnd() * 9 });
    for (let i = 0; i < 130; i++) embers.push({ x: (rnd() - 0.5) * 1600, y: rnd() * 520, z: (rnd() - 0.5) * 1600, v: 14 + rnd() * 30 });
  }
  function sky(ctx, G, t) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#3d1038"); g.addColorStop(0.30, "#8a1e2e"); g.addColorStop(0.55, "#d94f16");
    g.addColorStop(0.76, "#ff7a1a"); g.addColorStop(0.92, "#ffb03a"); g.addColorStop(1, "#ffd166");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    for (const st of stars) {
      const d = { x: Math.sin(st.a) * Math.cos(st.e), y: Math.sin(st.e), z: Math.cos(st.a) * Math.cos(st.e) };
      const p = projectDir(d); if (!p || p.x < -4 || p.x > W + 4 || p.y < -4 || p.y > H * 0.62) continue;
      ctx.globalAlpha = 0.35 + 0.4 * Math.abs(Math.sin(t * 0.7 + st.tw));
      ctx.fillStyle = "#ffe9d2"; ctx.fillRect(p.x, p.y, st.r, st.r);
    }
    ctx.globalAlpha = 1;
    drawPlanets(ctx, G, t);
    /* amber cloud decks, lit from below */
    const sorted = clouds.map(c => ({ c, p: project(c) })).filter(o => o.p && o.p.z < 5200).sort((a, b) => b.p.z - a.p.z);
    for (const { c, p } of sorted) {
      const w = c.w * p.s * 0.5; if (w < 8 || p.x < -w || p.x > W + w) continue;
      ctx.save(); ctx.translate(p.x, p.y);
      for (let i = 0; i < 5; i++) {
        const ox = Math.sin(c.seed + i * 1.7) * w * 0.42, oy = Math.cos(c.seed * 2 + i) * w * 0.05;
        const rg = ctx.createRadialGradient(ox, oy, 2, ox, oy, w * 0.34);
        rg.addColorStop(0, "rgba(255,176,102,0.20)"); rg.addColorStop(0.6, "rgba(199,67,27,0.13)"); rg.addColorStop(1, "rgba(110,23,48,0)");
        ctx.fillStyle = rg; ctx.beginPath(); ctx.ellipse(ox, oy, w * 0.36, w * 0.042, 0, 0, 7); ctx.fill();
      }
      ctx.restore();
    }
  }
  function planet(ctx, cx, cy, R, hue, t, seed) {
    if (R < 20) return;
    const glow = ctx.createRadialGradient(cx, cy, R * 0.7, cx, cy, R * 1.45);
    glow.addColorStop(0, hue.glow); glow.addColorStop(1, "rgba(255,122,26,0)");
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, R * 1.45, 0, 7); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.clip();
    const body = ctx.createRadialGradient(cx - R * 0.42, cy - R * 0.38, R * 0.1, cx, cy, R * 1.25);
    body.addColorStop(0, hue.light); body.addColorStop(0.45, hue.mid); body.addColorStop(0.82, hue.dark); body.addColorStop(1, "#1c0518");
    ctx.fillStyle = body; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
    for (let i = 0; i < 9; i++) {
      const yy = cy - R + (i + 0.5) * (R * 2 / 9) + Math.sin(seed + i * 2.3) * R * 0.03;
      ctx.fillStyle = i % 2 ? hue.bandA : hue.bandB;
      ctx.beginPath(); ctx.ellipse(cx + Math.sin(seed + i) * R * 0.08, yy, R * 1.02, R * (0.045 + 0.02 * Math.sin(seed * 3 + i)), 0.06, 0, 7); ctx.fill();
    }
    for (let i = 0; i < 26; i++) {
      const a = seed * 7 + i * 2.399, rr = R * (0.15 + 0.78 * ((i * 37 % 100) / 100));
      const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr * 0.92, cr = R * (0.018 + 0.05 * ((i * 53 % 100) / 100));
      ctx.fillStyle = "rgba(28,5,24,0.35)"; ctx.beginPath(); ctx.arc(x, y, cr, 0, 7); ctx.fill();
      ctx.strokeStyle = "rgba(255,217,168,0.4)"; ctx.lineWidth = Math.max(1, R * 0.006);
      ctx.beginPath(); ctx.arc(x, y, cr, Math.PI * 1.05, Math.PI * 1.75); ctx.stroke();
    }
    const term = ctx.createLinearGradient(cx - R, cy, cx + R, cy);
    term.addColorStop(0, "rgba(0,0,0,0)"); term.addColorStop(0.72, "rgba(10,0,20,0.12)"); term.addColorStop(1, "rgba(10,0,20,0.66)");
    ctx.fillStyle = term; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
    ctx.restore();
    ctx.strokeStyle = hue.rim; ctx.lineWidth = Math.max(2, R * 0.012);
    ctx.beginPath(); ctx.arc(cx, cy, R, Math.PI * 0.65, Math.PI * 1.85); ctx.stroke();
  }
  function drawPlanets(ctx, G, t) {
    const dirA = V.norm({ x: -0.31, y: 0.335, z: 1 }), dirB = V.norm({ x: 0.275, y: 0.255, z: 1 });
    const a = projectDir(dirA), b = projectDir(dirB);
    const front = G.sortie ? SORTIES[G.sortie].front : 0;
    const RA = focal * (0.375 + front * 0.03), RB = focal * (0.295 + front * 0.026);
    if (b) planet(ctx, b.x, b.y, RB, { light: "#ffd9a8", mid: "#c7431b", dark: "#57122e", bandA: "rgba(255,217,168,0.20)", bandB: "rgba(87,18,46,0.28)", glow: "rgba(255,140,40,0.35)", rim: "rgba(255,217,168,0.85)" }, t, 3.1);
    if (a) planet(ctx, a.x, a.y, RA, { light: "#ffe9c9", mid: "#e86a1e", dark: "#6e1730", bandA: "rgba(255,233,201,0.22)", bandB: "rgba(110,23,48,0.30)", glow: "rgba(255,150,50,0.42)", rim: "rgba(255,233,201,0.95)" }, t, 7.7);
    if (a && b) {
      /* collision glare + ejecta arc where the limbs meet */
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 + RA * 0.12;
      const fl = 0.75 + 0.25 * Math.sin(t * 2.6);
      const fg = ctx.createRadialGradient(mx, my, 2, mx, my, RA * 0.62 * fl);
      fg.addColorStop(0, "rgba(255,255,240,0.95)"); fg.addColorStop(0.25, "rgba(255,209,102,0.75)");
      fg.addColorStop(0.6, "rgba(255,110,0,0.32)"); fg.addColorStop(1, "rgba(255,110,0,0)");
      ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(mx, my, RA * 0.62 * fl, 0, 7); ctx.fill();
      ctx.strokeStyle = "rgba(255,233,201,0.8)"; ctx.lineWidth = 2;
      for (let i = 0; i < 22; i++) {
        const ang = i * 2.399 + t * 0.05, len = RA * (0.16 + 0.3 * ((i * 41 % 100) / 100));
        ctx.beginPath(); ctx.moveTo(mx + Math.cos(ang) * RA * 0.1, my + Math.sin(ang) * RA * 0.1);
        ctx.lineTo(mx + Math.cos(ang) * (RA * 0.1 + len), my + Math.sin(ang) * (RA * 0.1 + len)); ctx.stroke();
      }
      ctx.fillStyle = "rgba(255,217,168,0.9)";
      for (let i = 0; i < 70; i++) {
        const u = (i * 37 % 100) / 100, ang = -2.4 + u * 2.6 + Math.sin(t * 0.3 + i) * 0.02;
        const rr = RA * (0.35 + 0.85 * ((i * 61 % 100) / 100));
        ctx.fillRect(mx + Math.cos(ang) * rr, my + Math.sin(ang) * rr * 0.55, 2.4, 2.4);
      }
    }
  }
  function ground(ctx, G, t) {
    /* sea + land base to horizon */
    const hz = project({ x: cam.x, y: 0, z: cam.z + 4000 });
    ctx.fillStyle = "#7a2c12"; ctx.fillRect(0, hz ? Math.max(0, hz.y) : H * 0.52, W, H);
    const cell = 150, range = 11;
    const cx0 = Math.round(cam.x / cell), cz0 = Math.round(cam.z / cell);
    const quads = [];
    for (let i = -range; i <= range; i++) for (let j = -range; j <= range; j++) {
      const x = (cx0 + i) * cell, z = (cz0 + j) * cell;
      quads.push({ x, z, d: Math.hypot(x - cam.x, z - cam.z) });
    }
    quads.sort((a, b) => b.d - a.d);
    for (const q of quads) {
      const sea = q.x < -430;
      const pts = [[q.x, q.z], [q.x + cell, q.z], [q.x + cell, q.z + cell], [q.x, q.z + cell]]
        .map(([x, z]) => project({ x, y: groundHeight(x, z), z }));
      if (pts.some(p => !p)) continue;
      const checker = ((Math.round(q.x / cell) + Math.round(q.z / cell)) & 1) === 0;
      let fill;
      if (sea) fill = checker ? "#a34a18" : "#b05216";
      else fill = checker ? "#8a4a20" : "#985420";
      poly(ctx, pts, fill, sea ? "rgba(255,176,102,0.20)" : "rgba(40,14,2,0.35)", 1);
      if (sea && q.d < 1900) {
        /* sun glitter path on the bay */
        const p = project({ x: q.x + cell / 2, y: 0, z: q.z + cell / 2 });
        if (p) {
          ctx.fillStyle = "rgba(255,209,102," + (0.10 + 0.13 * Math.abs(Math.sin(t * 1.7 + q.x * 0.05 + q.z * 0.03))) + ")";
          ctx.fillRect(p.x - cell * p.s * 0.3, p.y - 1.5, cell * p.s * 0.6, 3);
        }
      }
    }
    /* grand avenue + cross streets + waterfront promenade */
    const road = (x0, z0, x1, z1, w, color) => {
      const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, nx = -dz / l * w / 2, nz = dx / l * w / 2;
      poly(ctx, [[x0 + nx, z0 + nz], [x0 - nx, z0 - nz], [x1 - nx, z1 - nz], [x1 + nx, z1 + nz]]
        .map(([x, z]) => project({ x, y: 0.4, z })), color);
    };
    road(0, -1600, 0, 1650, 52, "#3a1c0c");
    road(-430, -1600, -430, 1650, 30, "#8a5a28");
    for (let z = -1380; z <= 1500; z += 276) road(-430, z, 1050, z, 24, "#46220e");
    for (let x = -312; x <= 1014; x += 234) if (Math.abs(x - WORLD.RUNWAY.x) > 60) road(x, -1600, x, 1650, 20, "#40200e");
    /* moving traffic lights on the avenue */
    for (let i = 0; i < 46; i++) {
      const dirn = i % 2 ? 1 : -1;
      const z = ((i * 173 + t * 46 * dirn) % 3200 + 3200) % 3200 - 1600;
      const p = project({ x: dirn * 13, y: 2.5, z });
      if (!p || p.z > 2200) continue;
      ctx.fillStyle = dirn > 0 ? "#ffe9a8" : "#ff5a3c";
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.2, 3.2 * p.s), 0, 7); ctx.fill();
    }
    drawRunway(ctx, t);
  }
  function drawRunway(ctx, t) {
    const R = WORLD.RUNWAY;
    const corners = [[R.x - R.w / 2, R.z0], [R.x + R.w / 2, R.z0], [R.x + R.w / 2, R.z1], [R.x - R.w / 2, R.z1]]
      .map(([x, z]) => project({ x, y: 0.6, z }));
    poly(ctx, corners, "#241612", "#ffd9a8", 2);
    for (let z = R.z0 + 30; z < R.z1 - 20; z += 56)
      line(ctx, project({ x: R.x, y: 0.8, z }), project({ x: R.x, y: 0.8, z: z + 30 }), "#ffe9d2", Math.max(1, 900 / Math.max(60, Math.abs(z - cam.z))));
    for (let i = -2; i <= 2; i++)
      line(ctx, project({ x: R.x + i * 6, y: 0.8, z: R.z0 + 8 }), project({ x: R.x + i * 6, y: 0.8, z: R.z0 + 44 }), "#ffffff", 2.5);
    for (let z = R.z0; z <= R.z1; z += 62) for (const sx of [-1, 1]) {
      const p = project({ x: R.x + sx * (R.w / 2 + 3), y: 1.5, z });
      if (!p) continue;
      const on = Math.sin(t * 4 - z * 0.02) > -0.2;
      ctx.fillStyle = on ? "#57e6c9" : "#175c4e";
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.4, 4.5 * p.s), 0, 7); ctx.fill();
    }
    /* PAPI lights + windsock + tower */
    for (let i = 0; i < 4; i++) {
      const p = project({ x: R.x - R.w / 2 - 14 - i * 7, y: 2, z: R.z0 + 130 });
      if (p) { ctx.fillStyle = i < 2 ? "#ffffff" : "#ff3b1a"; ctx.fillRect(p.x - 3, p.y - 3, 6, 6); }
    }
    const tw = { x: R.x + 88, z: R.z0 + 210 };
    box(ctx, tw.x, tw.z, 20, 20, 62, "#5a2c14", "#8a4a1e", 5);
    const cab = project({ x: tw.x, y: 66, z: tw.z });
    if (cab) { ctx.fillStyle = "#b8fff0"; ctx.fillRect(cab.x - 13 * cab.s * 2, cab.y - 7 * cab.s * 2, 26 * cab.s * 2, 12 * cab.s * 2); }
    const sockBase = project({ x: R.x - 46, y: 0, z: R.z0 + 90 }), sockTop = project({ x: R.x - 46, y: 17, z: R.z0 + 90 });
    line(ctx, sockBase, sockTop, "#ffe9d2", 2);
    if (sockTop) {
      ctx.fillStyle = "#ff7a1a"; ctx.beginPath();
      ctx.moveTo(sockTop.x, sockTop.y); ctx.lineTo(sockTop.x + 26, sockTop.y + 4 + Math.sin(t * 3) * 3);
      ctx.lineTo(sockTop.x, sockTop.y + 9); ctx.closePath(); ctx.fill();
    }
  }
  function box(ctx, x, z, w, d, h, color, roof, seed) {
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => ({ x: x + sx * w / 2, z: z + sz * d / 2 }));
    const bot = c.map(p => project({ x: p.x, y: 0, z: p.z }));
    const top = c.map(p => project({ x: p.x, y: h, z: p.z }));
    if (bot.some(p => !p) || top.some(p => !p)) return null;
    const shade = ["rgba(0,0,0,0.34)", "rgba(0,0,0,0.10)", "rgba(255,190,110,0.14)", "rgba(0,0,0,0.22)"];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const mid = { x: (c[i].x + c[j].x) / 2 - x, z: (c[i].z + c[j].z) / 2 - z };
      if ((cam.x - x) * mid.x + (cam.z - z) * mid.z <= 0) continue;
      poly(ctx, [bot[i], bot[j], top[j], top[i]], color);
      poly(ctx, [bot[i], bot[j], top[j], top[i]], shade[i]);
      drawWindows(ctx, c[i], c[j], h, seed + i * 13.7);
    }
    poly(ctx, top, roof, "rgba(255,217,168,0.35)", 1);
    return top;
  }
  function drawWindows(ctx, a, b, h, seed) {
    const dist = Math.hypot((a.x + b.x) / 2 - cam.x, (a.z + b.z) / 2 - cam.z);
    if (dist > 1500 || h < 20) return;
    const cols = Math.max(2, Math.min(7, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / 9)));
    const rows = Math.max(2, Math.min(16, Math.round(h / 11)));
    for (let r = 0; r < rows; r++) for (let cix = 0; cix < cols; cix++) {
      const u = (cix + 0.5) / cols, v = (r + 0.55) / rows;
      const lit = Math.sin(seed * 12.9 + r * 78.2 + cix * 37.7) > -0.25;
      if (!lit) continue;
      const p = project({ x: a.x + (b.x - a.x) * u, y: h * v, z: a.z + (b.z - a.z) * u });
      if (!p) continue;
      const sz = Math.max(1, 3.4 * p.s);
      ctx.fillStyle = Math.sin(seed + r * 3 + cix) > 0.55 ? "#b8fff0" : "#ffd166";
      ctx.globalAlpha = 0.85; ctx.fillRect(p.x - sz / 2, p.y - sz / 2, sz, sz * 1.25); ctx.globalAlpha = 1;
    }
  }
  function city(ctx, G, t) {
    const items = [];
    for (const b of WORLD.buildings) {
      const d = Math.hypot(b.x - cam.x, b.z - cam.z);
      if (d < 2600) items.push({ d, fn: () => {
        box(ctx, b.x, b.z, b.w, b.d, b.h, b.c, b.roof, b.seed);
        if (b.h > 42 && d < 1300) { /* rooftop plant, water tower, beacon */
          const ox = Math.sin(b.seed * 3.1) * b.w * 0.22, oz = Math.cos(b.seed * 2.3) * b.d * 0.22;
          const top = project({ x: b.x + ox, y: b.h, z: b.z + oz });
          if (top) {
            ctx.fillStyle = "#5a3418";
            const s2 = Math.max(2, 13 * top.s);
            ctx.fillRect(top.x - s2 / 2, top.y - s2 * 0.8, s2, s2 * 0.8);
            if (b.h > 85 && Math.sin(t * 2.2 + b.seed) > 0.2) {
              ctx.fillStyle = "#ff3b1a"; ctx.beginPath(); ctx.arc(top.x, top.y - s2 - 2, 2.6, 0, 7); ctx.fill();
            }
          }
        }
      } });
    }
    for (const tr of WORLD.trees) {
      const d = Math.hypot(tr.x - cam.x, tr.z - cam.z);
      if (d < 1500) items.push({ d, fn: () => {
        const base = project({ x: tr.x, y: 0, z: tr.z }), tip = project({ x: tr.x, y: tr.h, z: tr.z });
        if (!base || !tip) return;
        const w = Math.max(2, tr.h * 0.42 * tip.s);
        ctx.fillStyle = "#2e4a1a"; ctx.beginPath();
        ctx.moveTo(tip.x, tip.y); ctx.lineTo(base.x - w, base.y); ctx.lineTo(base.x + w, base.y); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "rgba(255,150,60,0.35)"; ctx.beginPath();
        ctx.moveTo(tip.x, tip.y); ctx.lineTo(base.x, base.y); ctx.lineTo(base.x + w, base.y); ctx.closePath(); ctx.fill();
      } });
    }
    for (const tk of WORLD.tanks) {
      const d = Math.hypot(tk.x - cam.x, tk.z - cam.z);
      if (d < 2200) items.push({ d, fn: () => {
        box(ctx, tk.x, tk.z, tk.r * 1.7, tk.r * 1.7, tk.h, "#8a8f96", "#c9ced6", tk.x);
        const p = project({ x: tk.x, y: tk.h + 2, z: tk.z });
        if (p) { ctx.fillStyle = "#ff5a3c"; ctx.font = "900 " + Math.max(8, 26 * p.s) + "px Arial"; ctx.textAlign = "center"; ctx.fillText("RESCUE FUEL", p.x, p.y); }
      } });
    }
    for (const st of WORLD.stacks) {
      const d = Math.hypot(st.x - cam.x, st.z - cam.z);
      if (d < 2400) items.push({ d, fn: () => {
        box(ctx, st.x, st.z, 15, 15, st.h, "#6e3a22", "#3a1c0c", st.z);
        for (let i = 0; i < 6; i++) {
          const u = (t * 0.14 + i / 6) % 1;
          const p = project({ x: st.x + u * 90, y: st.h + 8 + u * 70, z: st.z + u * 24 });
          if (!p) continue;
          ctx.fillStyle = "rgba(70,34,20," + (0.42 * (1 - u)) + ")";
          ctx.beginPath(); ctx.arc(p.x, p.y, (12 + u * 42) * p.s * 2.2, 0, 7); ctx.fill();
        }
        const bl = project({ x: st.x, y: st.h + 3, z: st.z });
        if (bl && Math.sin(t * 2.4 + st.z) > 0) { ctx.fillStyle = "#ff3b1a"; ctx.beginPath(); ctx.arc(bl.x, bl.y, 3.4, 0, 7); ctx.fill(); }
      } });
    }
    for (const cr of WORLD.cranes) {
      const d = Math.hypot(cr.x - cam.x, cr.z - cam.z);
      if (d < 2400) items.push({ d, fn: () => {
        const a = project({ x: cr.x, y: 0, z: cr.z }), b = project({ x: cr.x, y: cr.h, z: cr.z });
        const tip = project({ x: cr.x + cr.dir * cr.arm, y: cr.h, z: cr.z });
        const back = project({ x: cr.x - cr.dir * 24, y: cr.h, z: cr.z });
        line(ctx, a, b, "#2c1a10", Math.max(2, 7 * (b ? b.s : 0.2)));
        line(ctx, back, tip, "#2c1a10", Math.max(2, 5 * (b ? b.s : 0.2)));
        line(ctx, b, tip, "rgba(255,217,168,0.7)", 1.2);
        const hook = project({ x: cr.x + cr.dir * cr.arm * 0.72, y: cr.h * (0.45 + 0.1 * Math.sin(t * 0.6 + cr.z)), z: cr.z });
        line(ctx, project({ x: cr.x + cr.dir * cr.arm * 0.72, y: cr.h, z: cr.z }), hook, "rgba(255,233,210,0.8)", 1.2);
        if (hook) { ctx.fillStyle = "#c7431b"; const s2 = Math.max(3, 22 * hook.s); ctx.fillRect(hook.x - s2 / 2, hook.y, s2, s2 * 0.55); }
        if (b) { ctx.fillStyle = "#ffcf3a"; ctx.beginPath(); ctx.arc(b.x, b.y - 4, 3, 0, 7); ctx.fill(); }
      } });
    }
    for (const sh of WORLD.ships) {
      const d = Math.hypot(sh.x - cam.x, sh.z - cam.z);
      if (d < 2800) items.push({ d, fn: () => {
        const bob = Math.sin(t * 0.7 + sh.z * 0.01) * 1.2;
        const hull = [[-16, -sh.len / 2], [16, -sh.len / 2], [10, sh.len / 2], [-10, sh.len / 2]]
          .map(([dx, dz]) => project({ x: sh.x + dx, y: 6 + bob, z: sh.z + dz }));
        poly(ctx, hull, sh.hue > 0.5 ? "#37424e" : "#5a2c14", "rgba(255,217,168,0.4)", 1);
        for (let i = 0; i < 5; i++)
          box(ctx, sh.x, sh.z - sh.len / 3 + i * sh.len / 6, 24, sh.len / 8, 15 + bob, ["#c7431b", "#1f7a6e", "#d98a1e", "#37506e", "#8a2c3a"][i % 5], "#2c1a10", i * 7 + sh.z);
        box(ctx, sh.x, sh.z + sh.len * 0.36, 22, 18, 30 + bob, "#e8e2d4", "#8a4a1e", sh.z);
      } });
    }
    items.sort((a, b) => b.d - a.d);
    for (const it of items) it.fn();
    /* street lamps */
    ctx.fillStyle = "#ffd166";
    for (const l of WORLD.lamps) {
      const p = project({ x: l.x, y: 9, z: l.z });
      if (!p || p.z > 1700) continue;
      ctx.globalAlpha = 0.75; ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1, 3.6 * p.s), 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    /* rim hills */
    for (const h of WORLD.hills) {
      const x = Math.sin(h.a) * h.r, z = Math.cos(h.a) * h.r;
      const base = project({ x, y: 0, z }), tip = project({ x, y: h.h, z });
      if (!base || !tip || base.z > 5200) continue;
      const w = h.w * base.s * 0.5;
      ctx.fillStyle = "rgba(110,36,48,0.42)"; ctx.beginPath();
      ctx.moveTo(tip.x, tip.y); ctx.lineTo(base.x - w * 1.7, base.y + 30); ctx.lineTo(base.x + w * 1.7, base.y + 30); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(255,150,60,0.16)"; ctx.beginPath();
      ctx.moveTo(tip.x, tip.y); ctx.lineTo(base.x, base.y + 30); ctx.lineTo(base.x + w, base.y + 30); ctx.closePath(); ctx.fill();
    }
  }
  function rings(ctx, G, t) {
    G.rings.forEach((ring, idx) => {
      const active = idx === G.ringIndex, done = ring.done;
      const pts = [];
      for (let i = 0; i <= 40; i++) {
        const a = (i / 40) * Math.PI * 2;
        pts.push(project({ x: ring.x + Math.cos(a) * ring.r, y: ring.y + Math.sin(a) * ring.r, z: ring.z }));
      }
      if (pts.some(p => !p)) return;
      const c = project(ring); if (!c) return;
      const col = done ? "rgba(120,255,170,0.35)" : active ? "#57e6c9" : "rgba(255,176,58,0.75)";
      if (active) {
        const glow = ctx.createRadialGradient(c.x, c.y, 4, c.x, c.y, ring.r * c.s * 1.5);
        glow.addColorStop(0, "rgba(87,230,201,0.20)"); glow.addColorStop(1, "rgba(87,230,201,0)");
        ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(c.x, c.y, ring.r * c.s * 1.5, 0, 7); ctx.fill();
        /* light column to the street so the target reads from anywhere */
        const foot = project({ x: ring.x, y: 0, z: ring.z });
        if (foot) {
          const lg = ctx.createLinearGradient(c.x, c.y, foot.x, foot.y);
          lg.addColorStop(0, "rgba(87,230,201,0.5)"); lg.addColorStop(1, "rgba(87,230,201,0.02)");
          ctx.strokeStyle = lg; ctx.lineWidth = Math.max(2, 7 * c.s);
          ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(foot.x, foot.y); ctx.stroke();
        }
      }
      ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
      ctx.strokeStyle = col; ctx.lineWidth = Math.max(2.5, (active ? 7.5 : 4.5) * c.s);
      ctx.shadowColor = col; ctx.shadowBlur = active ? 22 : 8; ctx.stroke(); ctx.shadowBlur = 0;
      ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
      ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = Math.max(1, 1.8 * c.s); ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = t * (active ? 1.6 : 0.5) + i * Math.PI / 4;
        const p = project({ x: ring.x + Math.cos(a) * ring.r, y: ring.y + Math.sin(a) * ring.r, z: ring.z });
        if (p) { ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.6, 4.6 * c.s), 0, 7); ctx.fill(); }
      }
      if (!done) {
        ctx.fillStyle = active ? "#b8fff0" : "#ffd9a8";
        ctx.font = "900 " + Math.max(11, Math.min(22, 30 * c.s)) + "px Arial"; ctx.textAlign = "center";
        const dist = Math.round(Math.hypot(ring.x - G.plane.x, ring.y - G.plane.y, ring.z - G.plane.z));
        ctx.fillText((active ? "▼ EVAC RING " : "RING ") + (idx + 1) + " · " + dist + "m", c.x, c.y - ring.r * c.s - 12);
      }
    });
  }
  function debrisAndTraffic(ctx, G, t) {
    for (const d of G.debris) {
      const p = project(d); if (!p || p.z > 2600) continue;
      const tail = project({ x: d.x - d.vx * 0.55, y: d.y - d.vy * 0.55, z: d.z - d.vz * 0.55 });
      if (tail) {
        const lg = ctx.createLinearGradient(p.x, p.y, tail.x, tail.y);
        lg.addColorStop(0, "rgba(255,240,200,0.95)"); lg.addColorStop(0.4, "rgba(255,110,0,0.75)"); lg.addColorStop(1, "rgba(255,60,0,0)");
        ctx.strokeStyle = lg; ctx.lineWidth = Math.max(1.5, d.r * p.s * 0.8);
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(tail.x, tail.y); ctx.stroke();
      }
      if (p.z < 46) continue;
      const r = Math.min(30, Math.max(1.6, d.r * p.s));
      ctx.fillStyle = "#3a2018"; ctx.beginPath();
      for (let i = 0; i < 7; i++) {
        const a = d.spin + i * Math.PI * 2 / 7, rr = r * (0.7 + 0.45 * Math.sin(d.seed + i * 2.7));
        const x = p.x + Math.cos(a) * rr, y = p.y + Math.sin(a) * rr;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(255,150,60,0.9)"; ctx.lineWidth = 1.4; ctx.stroke();
    }
    /* fellow rescue planes working the bay */
    for (let i = 0; i < 3; i++) {
      const a = t * 0.05 * (i + 1) + i * 2.2;
      const pos = { x: Math.sin(a) * (520 + i * 190), y: 240 + i * 70 + Math.sin(t * 0.4 + i) * 14, z: Math.cos(a) * (620 + i * 160) };
      const p = project(pos); if (!p || p.z > 3000) continue;
      const s2 = Math.max(3, 30 * p.s), bank = Math.cos(a) * 0.5;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(bank);
      ctx.fillStyle = "#2c1a10";
      ctx.beginPath(); ctx.moveTo(-s2, 0); ctx.lineTo(0, -s2 * 0.16); ctx.lineTo(s2, 0); ctx.lineTo(s2 * 0.3, s2 * 0.14); ctx.lineTo(-s2 * 0.3, s2 * 0.14); ctx.closePath(); ctx.fill();
      ctx.fillStyle = Math.sin(t * 5 + i * 2) > 0 ? "#ff3b1a" : "#57e6c9";
      ctx.beginPath(); ctx.arc(0, 0, Math.max(1.4, s2 * 0.09), 0, 7); ctx.fill();
      ctx.restore();
    }
    /* wind-blown embers, slanted by the gravity tilt */
    ctx.strokeStyle = "rgba(255,190,110,0.55)"; ctx.lineWidth = 1.3;
    for (const e of embers) {
      const x = cam.x + ((e.x - cam.x) % 1600 + 2400) % 1600 - 800;
      const z = cam.z + ((e.z - cam.z) % 1600 + 2400) % 1600 - 800;
      const y = ((e.y - t * e.v) % 520 + 520) % 520 + 8;
      const p = project({ x, y, z }); if (!p || p.z > 900) continue;
      const slant = (G.tiltNow || 0) * 1.6;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + slant, p.y + 9 * p.s + 3); ctx.stroke();
    }
  }
  function particles(ctx, G) {
    for (const pt of G.particles) {
      const p = project(pt); if (!p) continue;
      const r = Math.max(1, pt.size * p.s * (1 + pt.age * 1.6));
      ctx.globalAlpha = Math.max(0, 1 - pt.age / pt.life) * 0.75;
      ctx.fillStyle = pt.color; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function ownPlane(ctx, G, t) {
    if (G.view === "cockpit") return cockpit(ctx, G, t);
    const pl = G.plane, ac = AIRCRAFT[G.aircraft];
    const cx = W / 2, cy = H * 0.625;
    const bank = -pl.roll * 0.85, pitchPx = -pl.pitch * 90;
    ctx.save(); ctx.translate(cx, cy + pitchPx * 0.25); ctx.rotate(bank);
    const S = 1.62;
    /* chase camera sits above-behind: foreshorten the airframe so the tail
       reads near and large, the nose far and small — never a top-down icon */
    ctx.scale(S * 1.14, S * 0.60);
    /* contrail ribbons from wingtips */
    ctx.strokeStyle = "rgba(255,233,210,0.35)"; ctx.lineWidth = 3;
    for (const sx of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(sx * 118, 6);
      ctx.quadraticCurveTo(sx * 128, 42, sx * (104 + Math.sin(t * 3 + sx) * 8), 96); ctx.stroke();
    }
    /* tailplane + fin */
    ctx.fillStyle = ac.accent;
    ctx.beginPath(); ctx.moveTo(-44, 34); ctx.lineTo(44, 34); ctx.lineTo(30, 46); ctx.lineTo(-30, 46); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(7, 40); ctx.lineTo(-7, 40); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#ffffff"; ctx.font = "900 11px Arial"; ctx.textAlign = "center"; ctx.fillText("RESCUE", 0, 30);
    /* main wing with dihedral, flaps, aileron deflection from roll input */
    const ail = G.input.roll * 7;
    for (const sx of [-1, 1]) {
      const g = ctx.createLinearGradient(0, 0, sx * 125, 0);
      g.addColorStop(0, ac.color); g.addColorStop(1, "#7a2c12");
      ctx.fillStyle = g; ctx.beginPath();
      ctx.moveTo(sx * 12, -8); ctx.lineTo(sx * 122, 2 - Math.abs(pl.roll) * 4); ctx.lineTo(sx * 126, 12);
      ctx.lineTo(sx * 118, 17 + (sx > 0 ? ail : -ail)); ctx.lineTo(sx * 14, 14); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(28,10,2,0.65)"; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.fillStyle = ac.accent; ctx.fillRect(sx > 0 ? 96 : -122, 4, 26, 9);
      /* rescue cross on each wing */
      ctx.fillStyle = "#ffffff";
      const wx = sx * 66; ctx.fillRect(wx - 3, 0, 6, 15); ctx.fillRect(wx - 8, 4.5, 16, 6);
      /* nav light */
      ctx.fillStyle = sx < 0 ? "#ff3b1a" : "#3aff7a";
      ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = Math.sin(t * 6) > 0 ? 16 : 3;
      ctx.beginPath(); ctx.arc(sx * 124, 8, 4, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
      /* underwing rescue pod */
      ctx.fillStyle = "#e8e2d4"; ctx.beginPath(); ctx.ellipse(sx * 52, 19, 17, 6.5, 0, 0, 7); ctx.fill();
      ctx.fillStyle = "#ff3b1a"; ctx.fillRect(sx * 52 - 2, 14.5, 4, 9);
    }
    /* fuselage: tapered body, spine stripe, canopy, exhausts */
    const fg = ctx.createLinearGradient(-20, 0, 20, 0);
    fg.addColorStop(0, "#8a4a1e"); fg.addColorStop(0.42, "#ffe9d2"); fg.addColorStop(0.58, "#fff7ea"); fg.addColorStop(1, "#8a4a1e");
    ctx.fillStyle = fg; ctx.beginPath();
    ctx.moveTo(0, -58); ctx.quadraticCurveTo(17, -34, 16, 2); ctx.quadraticCurveTo(14, 34, 6, 50);
    ctx.lineTo(-6, 50); ctx.quadraticCurveTo(-14, 34, -16, 2); ctx.quadraticCurveTo(-17, -34, 0, -58);
    ctx.closePath(); ctx.fill(); ctx.strokeStyle = "rgba(28,10,2,0.6)"; ctx.stroke();
    ctx.fillStyle = ac.color; ctx.fillRect(-16, 16, 32, 7);
    const cg = ctx.createLinearGradient(0, -46, 0, -12);
    cg.addColorStop(0, "#b8fff0"); cg.addColorStop(0.5, "#1f5a6e"); cg.addColorStop(1, "#0e2c3a");
    ctx.fillStyle = cg; ctx.beginPath(); ctx.ellipse(0, -28, 10.5, 19, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.75)"; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.ellipse(-3, -34, 4.5, 11, -0.25, Math.PI * 0.9, Math.PI * 1.7); ctx.stroke();
    ctx.fillStyle = "#2c1a10"; ctx.font = "900 10px Arial"; ctx.fillText(ac.name.split(" ")[0], 0, 12);
    /* prop blur disc + spinner, speed from throttle */
    ctx.save(); ctx.translate(0, -56);
    ctx.fillStyle = "rgba(255,233,210," + (0.10 + pl.throttle * 0.16) + ")";
    ctx.beginPath(); ctx.ellipse(0, 0, 46, 9 + pl.throttle * 5, 0, 0, 7); ctx.fill();
    ctx.rotate(t * (6 + pl.throttle * 40));
    ctx.fillStyle = "rgba(44,26,16,0.75)";
    for (let i = 0; i < 3; i++) { ctx.rotate(Math.PI * 2 / 3); ctx.beginPath(); ctx.ellipse(24, 0, 24, 4.2, 0, 0, 7); ctx.fill(); }
    ctx.restore();
    ctx.fillStyle = ac.accent; ctx.beginPath(); ctx.arc(0, -56, 6, 0, 7); ctx.fill();
    /* gear */
    if (pl.gear > 0.05) {
      ctx.strokeStyle = "#2c1a10"; ctx.lineWidth = 3.4;
      for (const sx of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(sx * 13, 22); ctx.lineTo(sx * 21, 22 + 22 * pl.gear); ctx.stroke();
        ctx.fillStyle = "#160802"; ctx.beginPath(); ctx.ellipse(sx * 21, 26 + 22 * pl.gear, 6, 8.5 * pl.gear + 1, 0, 0, 7); ctx.fill();
        ctx.fillStyle = "#c9ced6"; ctx.beginPath(); ctx.arc(sx * 21, 26 + 22 * pl.gear, 2.6, 0, 7); ctx.fill();
      }
    }
    ctx.restore();
    if (G.damage.engine < 55 || G.damage.hull < 45) {
      /* smoke/fire trail in screen space behind the plane */
      for (let i = 0; i < 9; i++) {
        const u = ((t * 1.4 + i / 9) % 1);
        ctx.fillStyle = G.damage.engine < 30 ? "rgba(255,110,0," + (0.55 * (1 - u)) + ")" : "rgba(40,26,20," + (0.5 * (1 - u)) + ")";
        ctx.beginPath(); ctx.arc(cx + Math.sin(i * 7 + t * 3) * 14 * u, cy + 40 + u * 150, 7 + u * 30, 0, 7); ctx.fill();
      }
    }
  }
  function cockpit(ctx, G, t) {
    const pl = G.plane, ac = AIRCRAFT[G.aircraft];
    /* nose + spinner */
    const ng = ctx.createLinearGradient(W / 2 - 130, 0, W / 2 + 130, 0);
    ng.addColorStop(0, "#7a3a16"); ng.addColorStop(0.5, ac.color); ng.addColorStop(1, "#7a3a16");
    ctx.fillStyle = ng; ctx.beginPath();
    ctx.moveTo(W / 2 - 128, H); ctx.quadraticCurveTo(W / 2 - 62, H * 0.66, W / 2, H * 0.63);
    ctx.quadraticCurveTo(W / 2 + 62, H * 0.66, W / 2 + 128, H); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(255,233,210,0.16)";
    ctx.beginPath(); ctx.ellipse(W / 2, H * 0.645, 150, 26, 0, 0, 7); ctx.fill();
    ctx.fillStyle = "#ffffff"; ctx.font = "900 17px Arial"; ctx.textAlign = "center";
    ctx.fillText("RESCUE", W / 2, H * 0.735);
    /* canopy frame pillars */
    ctx.strokeStyle = "#1c0d04"; ctx.lineWidth = 26;
    ctx.beginPath(); ctx.moveTo(-10, H); ctx.quadraticCurveTo(W * 0.16, H * 0.4, W * 0.30, -10); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(W + 10, H); ctx.quadraticCurveTo(W * 0.84, H * 0.4, W * 0.70, -10); ctx.stroke();
    ctx.lineWidth = 15; ctx.beginPath(); ctx.moveTo(W * 0.30, 0); ctx.quadraticCurveTo(W / 2, H * 0.075, W * 0.70, 0); ctx.stroke();
    /* instrument panel with six live round gauges */
    const py = H - 178;
    const pg = ctx.createLinearGradient(0, py, 0, H);
    pg.addColorStop(0, "#3a2010"); pg.addColorStop(1, "#140802");
    ctx.fillStyle = pg; ctx.beginPath();
    ctx.moveTo(W * 0.16, H); ctx.lineTo(W * 0.20, py + 26); ctx.quadraticCurveTo(W / 2, py - 26, W * 0.80, py + 26);
    ctx.lineTo(W * 0.84, H); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(255,166,66,0.8)"; ctx.lineWidth = 2; ctx.stroke();
    const gauges = [
      ["SPD kt", pl.speed * 1.94, 220], ["ALT m", pl.y, 900], ["HDG", ((pl.heading * 180 / Math.PI) % 360 + 360) % 360, 360],
      ["VSI", pl.vy * 4 + 50, 100], ["FUEL %", pl.fuel, 100], ["THR %", pl.throttle * 100, 100]
    ];
    gauges.forEach(([label, val, max], i) => {
      const gx = W * 0.258 + i * W * 0.079, gy = py + 74, gr = 41;
      ctx.fillStyle = "#0e0602"; ctx.beginPath(); ctx.arc(gx, gy, gr, 0, 7); ctx.fill();
      ctx.strokeStyle = "#ffab5e"; ctx.lineWidth = 2.4; ctx.stroke();
      for (let k = 0; k <= 10; k++) {
        const a = Math.PI * 0.75 + k / 10 * Math.PI * 1.5;
        ctx.strokeStyle = k > 8 ? "#ff3b1a" : "#ffd9a8"; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(gx + Math.cos(a) * (gr - 9), gy + Math.sin(a) * (gr - 9));
        ctx.lineTo(gx + Math.cos(a) * (gr - 3), gy + Math.sin(a) * (gr - 3)); ctx.stroke();
      }
      if (i === 1) { /* attitude ball behind altimeter label area */
        ctx.save(); ctx.beginPath(); ctx.arc(gx, gy, gr - 11, 0, 7); ctx.clip();
        ctx.translate(gx, gy); ctx.rotate(-pl.roll); ctx.translate(0, pl.pitch * 60);
        ctx.fillStyle = "#c7431b"; ctx.fillRect(-gr, -gr * 2, gr * 2, gr * 2);
        ctx.fillStyle = "#4a2410"; ctx.fillRect(-gr, 0, gr * 2, gr * 2);
        ctx.fillStyle = "#ffe9d2"; ctx.fillRect(-gr, -1.4, gr * 2, 2.8);
        ctx.restore();
      }
      const a = Math.PI * 0.75 + Math.max(0, Math.min(1, val / max)) * Math.PI * 1.5;
      ctx.strokeStyle = "#57e6c9"; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + Math.cos(a) * (gr - 13), gy + Math.sin(a) * (gr - 13)); ctx.stroke();
      ctx.fillStyle = "#ffe9d2"; ctx.beginPath(); ctx.arc(gx, gy, 4.5, 0, 7); ctx.fill();
      ctx.font = "800 11px Arial"; ctx.fillStyle = "#ffab5e"; ctx.fillText(label, gx, gy + gr + 17);
      ctx.font = "900 14px Arial"; ctx.fillStyle = "#ffffff";
      ctx.fillText(String(Math.round(i === 3 ? pl.vy : val)), gx, gy + 24);
    });
    /* warning lamps */
    const lamps = [["GEAR", pl.gear > 0.9, "#3aff7a"], ["STALL", pl.stalled, "#ff3b1a"], ["FUEL LO", pl.fuel < 18, "#ffcf3a"], ["TILT", Math.abs(G.tiltNow) > 8, "#ff7a1a"]];
    lamps.forEach(([label, on, col], i) => {
      const lx = W * 0.42 + i * W * 0.055, ly = py + 16;
      ctx.fillStyle = on ? col : "rgba(90,44,20,0.8)";
      ctx.shadowColor = col; ctx.shadowBlur = on ? 14 : 0;
      ctx.beginPath(); ctx.arc(lx, ly, 8, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
      ctx.font = "800 9.5px Arial"; ctx.fillStyle = "#ffd9a8"; ctx.fillText(label, lx, ly + 22);
    });
  }
  function draw(ctx, G, t) {
    W = ctx.canvas.width; H = ctx.canvas.height; focal = H * 0.98;
    const pl = G.plane;
    const pb = makeBasis(pl.heading, pl.pitch, pl.roll);
    if (G.view === "cockpit") {
      cam = { x: pl.x + pb.f.x * 3, y: pl.y + 2.2, z: pl.z + pb.f.z * 3 };
      basis = makeBasis(pl.heading, pl.pitch * 0.92, pl.roll * 0.8);
    } else {
      cam = {
        x: pl.x - pb.f.x * 36 + pb.u.x * 11,
        y: pl.y - pb.f.y * 36 + pb.u.y * 11 + 4,
        z: pl.z - pb.f.z * 36 + pb.u.z * 11
      };
      basis = makeBasis(pl.heading, pl.pitch * 0.52 - 0.045, pl.roll * 0.42);
    }
    if (G.shake > 0) {
      cam.x += (Math.random() - 0.5) * G.shake; cam.y += (Math.random() - 0.5) * G.shake;
    }
    sky(ctx, G, t);
    ground(ctx, G, t);
    city(ctx, G, t);
    rings(ctx, G, t);
    debrisAndTraffic(ctx, G, t);
    particles(ctx, G);
    ownPlane(ctx, G, t);
    /* orange vignette + speed streaks */
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
    vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(28,6,0,0.52)");
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    if (pl.speed > 78 && G.state === "fly") {
      ctx.strokeStyle = "rgba(255,233,210,0.30)"; ctx.lineWidth = 2;
      for (let i = 0; i < 16; i++) {
        const a = i * 2.399 + t * 0.4, r0 = H * 0.40, r1 = r0 + (pl.speed - 70) * 1.5;
        ctx.beginPath();
        ctx.moveTo(W / 2 + Math.cos(a) * r0 * 1.5, H / 2 + Math.sin(a) * r0);
        ctx.lineTo(W / 2 + Math.cos(a) * r1 * 1.5, H / 2 + Math.sin(a) * r1); ctx.stroke();
      }
    }
  }
  return { draw, project: p => project(p) };
})();
