"use strict";
/* INCURSION LINE data: 12 sorties, 36 rings, 3 fronts, 18 refits, 24 feats, 4 aircraft. */
const FRONTS = [
  { name: "FRONT I — THE TILT", desc: "Gravity leans. Learn the lean." },
  { name: "FRONT II — THE RAIN OF STONE", desc: "Debris falls through the evacuation lanes." },
  { name: "FRONT III — THE COLLISION", desc: "The planets touch. Fly the last line out." }
];
const SORTIES = [
  { name: "First Light over Saffron", front: 0, rings: 2, time: 240, tilt: 3, debris: 0, wind: 2, cargo: "clinic kits", brief: "Thread two evacuation rings above Port Saffron and put her down on the harbour strip." },
  { name: "Clinic Run", front: 0, rings: 2, time: 230, tilt: 5, debris: 1, wind: 3, cargo: "blood plasma", brief: "The hospital roof beacon is lit. Rings first, then the narrow strip, crosswind off the sea." },
  { name: "Foundry Smoke", front: 0, rings: 3, time: 240, tilt: 6, debris: 2, wind: 4, cargo: "water pumps", brief: "Smoke columns mark the foundry quarter. Stay high until the last ring, then dive for the strip." },
  { name: "The Leaning Sea", front: 0, rings: 3, time: 235, tilt: 8, debris: 2, wind: 5, cargo: "life rafts", brief: "Gravity tilts the whole bay. Your artificial horizon is lying politely. Trust the rings." },
  { name: "Stone Rain over the Docks", front: 1, rings: 3, time: 230, tilt: 7, debris: 5, wind: 5, cargo: "generator cells", brief: "Debris from the upper planet is falling through the lanes. Push through or divert — your call." },
  { name: "Evacuation Wave Two", front: 1, rings: 3, time: 225, tilt: 9, debris: 6, wind: 6, cargo: "field surgeons", brief: "Three rings, one strip, no second passes promised. Fuel is counted in heartbeats now." },
  { name: "Crane Alley", front: 1, rings: 3, time: 220, tilt: 10, debris: 7, wind: 7, cargo: "radio relays", brief: "Low rings between the harbour cranes. Wingtips are a budget. Spend them wisely." },
  { name: "The Amber Hour", front: 1, rings: 3, time: 215, tilt: 11, debris: 8, wind: 8, cargo: "insulin crates", brief: "The sky turns the colour of a struck match. Debris, tilt and a dying light — all at once." },
  { name: "Touching Skies", front: 2, rings: 4, time: 240, tilt: 12, debris: 9, wind: 8, cargo: "evacuee manifests", brief: "The planets kiss above the bay. Four rings stand between the city and the dark." },
  { name: "The Narrow Strip", front: 2, rings: 4, time: 230, tilt: 13, debris: 10, wind: 10, cargo: "orphanage convoy codes", brief: "A crosswind landing on a strip barely wider than your wingspan, under falling stone." },
  { name: "Last Fuel in Saffron", front: 2, rings: 3, time: 200, tilt: 14, debris: 11, wind: 10, cargo: "the harbourmaster", brief: "Half tanks, full sky. Every throttle second is borrowed from the landing." },
  { name: "INCURSION LINE", front: 2, rings: 3, time: 210, tilt: 16, debris: 13, wind: 12, cargo: "everyone left", brief: "Fly the line itself: three rings through the collision glare, then land what is left of her." }
];
const AIRCRAFT = [
  { id: "kestrel", name: "KESTREL-9 Rescue", desc: "Balanced harbour rescue plane. Forgiving stall, honest rudder.", speed: 1.0, turn: 1.0, hull: 1.0, fuel: 1.0, color: "#ff8a2a", accent: "#57e6c9" },
  { id: "albatross", name: "ALBATROSS Heavy", desc: "Slow, huge tanks, shrugs off debris. Turns like a ferry.", speed: 0.86, turn: 0.78, hull: 1.45, fuel: 1.5, color: "#ffd166", accent: "#ff5a3c" },
  { id: "swift", name: "SWIFT Dart", desc: "Fast courier conversion. Thin skin, thirsty engine.", speed: 1.22, turn: 1.25, hull: 0.72, fuel: 0.78, color: "#57e6c9", accent: "#ff8a2a" },
  { id: "mule", name: "MULE-4 Workhorse", desc: "Crop-duster bones, rescue heart. Superb low-speed manners.", speed: 0.94, turn: 1.12, hull: 1.15, fuel: 1.15, color: "#ff5a3c", accent: "#ffe9d2" }
];
/* 18 refits: 6 systems x 3 tiers. Each tier really changes the flight model. */
const REFIT_SYSTEMS = [
  { key: "engine", name: "Engine", tiers: ["Polished intake (+6% thrust)", "Turbo-normaliser (+13% thrust)", "Incursion ramjet scoop (+22% thrust)"] },
  { key: "wing", name: "Wings", tiers: ["Vortex tabs (+8% roll)", "Slotted flaps (+16% roll, softer stall)", "Full-span ailerons (+25% roll)"] },
  { key: "armor", name: "Airframe", tiers: ["Debris mesh (+20% hull)", "Titanium leading edges (+45% hull)", "Collision plating (+75% hull)"] },
  { key: "tank", name: "Fuel", tiers: ["Aux bladder (+25% fuel)", "Wing tanks (+55% fuel)", "Ferry tank (+90% fuel)"] },
  { key: "gyro", name: "Gyro", tiers: ["Tilt compensator (-25% gravity lean)", "Inertial stack (-45% lean)", "Planet-lock gyro (-65% lean)"] },
  { key: "gear", name: "Landing gear", tiers: ["Long-stroke struts (kinder landings)", "Tundra tyres (rough-strip rated)", "Harbour arrestor hook (short stops)"] }
];
const REFIT_COST = [120, 300, 650];
const FEATS = [
  ["First Thread", "Fly through your first evacuation ring"],
  ["Clean Hands", "Finish a sortie with no damage"],
  ["Stone Dodger", "Survive a debris storm sortie"],
  ["Greased It", "Land under 2 m/s sink rate"],
  ["On Fumes", "Land with under 8% fuel"],
  ["Full House", "Clear all rings in one sortie"],
  ["Amber Ace", "Clear a Front II sortie"],
  ["Collision Pilot", "Clear a Front III sortie"],
  ["The Line Itself", "Clear INCURSION LINE"],
  ["Speed Merchant", "Exceed 190 kt"],
  ["Low and Slow", "Fly 10 s below 60 m above the city"],
  ["Rooftop Runner", "Pass within 25 m of a tower"],
  ["Diverted and Lived", "Use DIVERT and still land"],
  ["Pushed Through", "Use PUSH during a gravity spike"],
  ["Cockpit Pilot", "Clear a sortie in cockpit view"],
  ["Night Ledger", "Earn 1,000 total salvage"],
  ["Harbour Legend", "Earn 4,000 total salvage"],
  ["Refit Royalty", "Own 9 refits"],
  ["Full Hangar", "Own all 18 refits"],
  ["Four Wings", "Fly all 4 aircraft"],
  ["Half the Sky", "Clear 6 sorties"],
  ["Every Front", "Clear a sortie in each of the 3 fronts"],
  ["Feather Touch x3", "Three greased landings"],
  ["Untouchable", "Clear 3 sorties with no damage"]
];
const RANKS = ["Ramp Hand", "Harbour Pilot", "Ring Runner", "Tilt Walker", "Stone Dodger", "Amber Ace", "Line Keeper", "INCURSION LEGEND"];
function ringLayout(sortieIndex) {
  /* Deterministic ring course per sortie: seeded so every pilot flies the same line. */
  let s = 1234567 + sortieIndex * 987654;
  const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  const n = SORTIES[sortieIndex].rings, rings = [];
  let x = 0, z = -500;
  for (let i = 0; i < n; i++) {
    z += 420 + rnd() * 260;
    x = Math.max(-620, Math.min(620, x + (rnd() - 0.5) * 760));
    const y = 108 + rnd() * 132 + sortieIndex * 4;
    rings.push({ x, y, z, r: 46 - Math.min(14, sortieIndex), done: false });
  }
  return rings;
}
