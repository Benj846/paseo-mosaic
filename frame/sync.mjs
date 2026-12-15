// Copies the renderer and the catalog from the T3 Code fork that Mosaic is developed in, so the copies
// here cannot drift: node frame/sync.mjs <path to t3code-mosaic>
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const fork = process.argv[2];
if (!fork) throw new Error("Usage: node frame/sync.mjs <path to t3code-mosaic>");
const here = dirname(fileURLToPath(import.meta.url));

// canvas.tsx is this plugin's own: a page in HtmlFrame may not hold another frame (see src/canvas.tsx).
const RENDERER = [
  "chartkit.tsx", "charts-more.tsx", "charts.tsx", "code.tsx", "context.tsx", "diagrams.tsx",
  "everyday.tsx", "export.ts", "extra.tsx", "formula.ts", "genui.css", "interactive.tsx", "layout.ts",
  "live.tsx", "parser.ts", "patches.ts", "persist.ts", "proposal.tsx", "prose.tsx", "registry.tsx",
  "relaxed.ts", "render.tsx", "samples.ts", "table.tsx", "ticks.ts", "tools.tsx", "util.ts", "viz.tsx",
  "walkthrough.tsx",
];
for (const name of RENDERER) {
  const text = readFileSync(join(fork, "apps/web/src/genui", name), "utf8");
  writeFileSync(
    join(here, "src", name),
    text.replace(/"@t3tools\/genui\/(\w+)"/g, '"../lib/$1.ts"'),
  );
}
for (const name of ["catalog.ts", "express.ts", "prompt.ts", "state.ts"])
  copyFileSync(join(fork, "packages/genui/src", name), join(here, "lib", name));
console.log(`Copied ${RENDERER.length} renderer files and the catalog. Now run: npm run build:frame`);
