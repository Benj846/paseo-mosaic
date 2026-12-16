// Copies the renderer and the catalog from the T3 Code fork that Mosaic is developed in, so the copies
// here cannot drift: node frame/sync.mjs <path to t3code-mosaic>
import { copyFileSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
  "relaxed.ts", "render.tsx", "samplesTestFixtures.ts", "table.tsx", "ticks.ts", "tools.tsx", "util.ts",
  "viz.tsx", "walkthrough.tsx",
];
// Files the renderer imports from elsewhere in the fork's web app, copied into lib/.
const SUPPORT = [
  ["apps/web/src/lib/observeResize.ts", "observeResize.ts"],
  ["apps/web/src/hooks/useStableCallback.ts", "useStableCallback.ts"],
];
// Copies an earlier sync made that the fork has since renamed or dropped.
const STALE = ["src/samples.ts"];

// How the fork's import paths read here. The widgets' strings come from "gt-react", which this
// plugin does not have: build.mjs aliases it to src/gt.tsx, and the fork's i18n/messages.ts is
// src/messages.ts (both are this plugin's own, like canvas.tsx).
const IMPORTS = [
  [/"@t3tools\/genui\/(\w+)"/g, '"../lib/$1.ts"'],
  [/"\.\.\/i18n\/messages"/g, '"./messages.ts"'],
  [/"\.\.\/hooks\/(\w+)"/g, '"../lib/$1.ts"'],
  [/"\.\.\/lib\/(\w+)"/g, '"../lib/$1.ts"'],
];
const rewrite = (text) => IMPORTS.reduce((out, [from, to]) => out.replace(from, to), text);

for (const name of STALE) rmSync(join(here, name), { force: true });
for (const name of RENDERER) {
  const text = readFileSync(join(fork, "apps/web/src/genui", name), "utf8");
  writeFileSync(join(here, "src", name), rewrite(text));
}
for (const name of ["catalog.ts", "express.ts", "prompt.ts", "state.ts"])
  copyFileSync(join(fork, "packages/genui/src", name), join(here, "lib", name));
for (const [from, name] of SUPPORT)
  writeFileSync(join(here, "lib", name), readFileSync(join(fork, from), "utf8"));

// The fork's files may start to import something this plugin cannot bundle. Say so here, by file,
// instead of leaving it to a bundle error (or, for a path that resolves by luck, to nothing).
const PACKAGES = new Set([
  "gt-react",
  ...Object.keys(JSON.parse(readFileSync(join(here, "package.json"), "utf8")).dependencies),
]);
const copied = [
  ...RENDERER.map((name) => join("src", name)),
  ...["catalog.ts", "express.ts", "prompt.ts", "state.ts"].map((name) => join("lib", name)),
  ...SUPPORT.map(([, name]) => join("lib", name)),
];
// import/export ... from "x", import "x" and import("x"), at the start of a line.
const IMPORT = /^(?:import|export)\s[^;"]*?\sfrom\s*"([^"]+)"|^import\s*"([^"]+)"|^[^\n"]*\bimport\(\s*"([^"]+)"\)/gm;
const problems = [];
for (const file of copied) {
  if (file.endsWith(".css")) continue;
  const text = readFileSync(join(here, file), "utf8");
  for (const match of text.matchAll(IMPORT)) {
    const specifier = match[1] ?? match[2] ?? match[3];
    if (specifier.startsWith(".")) {
      const target = join(here, dirname(file), specifier);
      if (![target, `${target}.ts`, `${target}.tsx`].some(existsSync))
        problems.push(`${file}: "${specifier}" is not a file here`);
    } else if (!PACKAGES.has(specifier.split("/").slice(0, specifier.startsWith("@") ? 2 : 1).join("/"))) {
      problems.push(`${file}: "${specifier}" is not a dependency of the frame`);
    }
  }
}
if (problems.length) {
  console.error(`The fork now imports what the frame does not have:\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
console.log(`Copied ${RENDERER.length} renderer files and the catalog. Now run: npm run build:frame`);
