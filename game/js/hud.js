"use strict";
/* DOM HUD: tapes, compass, gauges, damage panel, minimap. */
const Hud = (() => {
  const $ = id => document.getElementById(id);
  let lastTape = "";
  function fmtTime(sec) {
    sec = Math.max(0, Math.ceil(sec));
    return "T-" + String((sec / 60) | 0).padStart(2, "0") + ":" + String(sec % 60).padStart(2, "0");
  }
  function tape(el, value, step, unit) {
    const base = Math.round(value / step) * step;
    let html = "";
    for (let i = -4; i <= 4; i++) {
      const v = base + i * step, y = 50 - i * 11 - ((value - base) / step) * 11;
      html += '<div class="tick" style="top:' + y + '%"><span>' + v + '</span><span>—</span></div>';
    }
    html += '<div class="now">' + Math.round(value) + unit + "</div>";
    el.innerHTML = html;
  }
  function update(G) {
    const pl = G.plane, so = SORTIES[G.sortie];
    $("chip-sortie").textContent = "SORTIE " + (G.sortie + 1) + "/12 · " + so.name.toUpperCase() + " · " + FRONTS[so.front].name;
    $("chip-gravity").textContent = "GRAVITY TILT " + G.tiltNow.toFixed(1) + "°" + (G.spike > 0 ? " · SPIKE!" : "");
    $("chip-timer").textContent = fmtTime(G.timeLeft);
    $("chip-score").textContent = "SALVAGE " + Math.round(G.career.salvage + G.score);
    const hdg = ((pl.heading * 180 / Math.PI) % 360 + 360) % 360;
    $("g-alt").textContent = Math.max(0, Math.round(pl.y));
    $("g-spd").textContent = Math.round(pl.speed * 1.94);
    $("g-hdg").textContent = String(Math.round(hdg)).padStart(3, "0") + "°";
    $("g-vsi").textContent = (pl.vy >= 0 ? "+" : "") + pl.vy.toFixed(1);
    $("g-thr").textContent = Math.round(pl.throttle * 100) + "%";
    $("g-fuel").textContent = Math.max(0, Math.round(pl.fuel));
    $("g-rings").textContent = G.rings.filter(r => r.done).length + "/" + G.rings.length;
    const key = Math.round(pl.y / 5) + "|" + Math.round(pl.speed);
    if (key !== lastTape) {
      lastTape = key;
      tape($("tape-left"), pl.speed * 1.94, 20, " kt");
      tape($("tape-right"), pl.y, 50, " m");
    }
    /* compass strip */
    let comp = "";
    const names = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" };
    for (let d = -60; d <= 60; d += 15) {
      const v = ((Math.round((hdg + d) / 15) * 15) % 360 + 360) % 360;
      const off = ((v - hdg + 540) % 360) - 180;
      comp += '<span style="left:' + (50 + off * 0.66) + '%">' + (names[v] || String(v).padStart(3, "0")) + "</span>";
    }
    $("compass").innerHTML = comp;
    /* objective + warnings */
    const ring = G.rings[G.ringIndex];
    if (G.state === "fly") {
      if (ring) {
        const dist = Math.round(Math.hypot(ring.x - pl.x, ring.y - pl.y, ring.z - pl.z));
        $("objective").textContent = "▲ FLY EVAC RING " + (G.ringIndex + 1) + "/" + G.rings.length + " · " + dist + "m · cargo: " + so.cargo;
      } else {
        const R = WORLD.RUNWAY;
        const dist = Math.round(Math.hypot(R.x - pl.x, pl.y, R.z0 + 300 - pl.z));
        $("objective").textContent = "▼ LAND ON HARBOUR STRIP · " + dist + "m · gear " + (pl.gear > 0.9 ? "DOWN" : "UP — press G") + " · into wind, gentle sink";
      }
    }
    const warn = $("warn");
    let w = "";
    if (pl.stalled) w = "STALL — NOSE DOWN, POWER UP";
    else if (G.spike > 0 && !G.diverted) w = "GRAVITY SPIKE — [X] DIVERT  or  [Z] PUSH THROUGH";
    else if (pl.fuel < 15 && pl.fuel > 0) w = "LOW FUEL";
    else if (pl.fuel <= 0) w = "ENGINE STARVED — GLIDE TO THE STRIP";
    else if (pl.y < 55 && pl.vy < -9) w = "SINK RATE — PULL UP";
    else if (G.debrisNear) w = "DEBRIS IN THE LANE";
    if (w) { warn.textContent = w; warn.classList.remove("hidden"); }
    else warn.classList.add("hidden");
    /* damage bars */
    const set = (id, v) => { const e = $(id); e.style.width = Math.max(0, v) + "%"; e.className = v < 55 ? "hurt" : ""; };
    set("d-lw", G.damage.lw); set("d-rw", G.damage.rw); set("d-en", G.damage.en);
    set("d-ta", G.damage.ta); set("d-hu", G.damage.hu);
    drawMinimap(G);
  }
  function drawMinimap(G) {
    const cv = $("minimap"), ctx = cv.getContext("2d"), S = 150, k = S / 3400;
    const px = x => S / 2 + x * k, pz = z => S / 2 - z * k;
    ctx.fillStyle = "#2c1004"; ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = "#8a3a16"; ctx.fillRect(0, 0, px(-430), S);
    ctx.fillStyle = "rgba(255,176,102,0.5)";
    for (const b of WORLD.towers) ctx.fillRect(px(b.x) - 1.5, pz(b.z) - 1.5, 3, 3);
    const R = WORLD.RUNWAY;
    ctx.fillStyle = "#57e6c9"; ctx.fillRect(px(R.x) - 2, pz(R.z1), 4, (R.z1 - R.z0) * k);
    ctx.font = "800 9px Arial"; ctx.fillText("STRIP", px(R.x) + 5, pz(R.z0 + 400));
    ctx.fillStyle = "#ffd166"; ctx.fillText("BAY", 8, 14);
    ctx.fillText("PORT SAFFRON", px(-120), pz(-1350));
    G.rings.forEach((r, i) => {
      ctx.strokeStyle = r.done ? "#3aff7a" : i === G.ringIndex ? "#57e6c9" : "#ffb03a";
      ctx.lineWidth = i === G.ringIndex ? 2.6 : 1.6;
      ctx.beginPath(); ctx.arc(px(r.x), pz(r.z), 6, 0, 7); ctx.stroke();
      ctx.fillStyle = "#fff"; ctx.fillText(String(i + 1), px(r.x) - 2.5, pz(r.z) + 3);
    });
    for (const d of G.debris) { ctx.fillStyle = "#ff5a3c"; ctx.fillRect(px(d.x) - 1.5, pz(d.z) - 1.5, 3, 3); }
    const pl = G.plane;
    ctx.save(); ctx.translate(px(pl.x), pz(pl.z)); ctx.rotate(pl.heading);
    ctx.fillStyle = "#ffffff"; ctx.beginPath();
    ctx.moveTo(0, -8); ctx.lineTo(5.5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5.5, 6); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = "rgba(255,166,66,0.6)"; ctx.strokeRect(0.5, 0.5, S - 1, S - 1);
  }
  return { update, fmtTime };
})();
