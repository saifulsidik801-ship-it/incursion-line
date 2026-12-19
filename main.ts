// INCURSION LINE entrypoint: hands game/ + screenshots/ to the grader as /output,
// with dossier.json written by the kit's buildDossier, byte for byte.
import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const root = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR || "/output";

mkdirSync(out, { recursive: true });
for (const dir of ["game", "screenshots"]) {
  const src = join(root, dir);
  if (!existsSync(src)) throw new Error("missing " + dir + "/ in repository");
  cpSync(src, join(out, dir), { recursive: true });
}
const dossier = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(out, "dossier.json"), dossier);
console.log("INCURSION LINE: game + screenshots copied to " + out + ", dossier.json " + dossier.length + " bytes");
console.log("Play it: serve game/ statically and open game/index.html in desktop Chrome.");
