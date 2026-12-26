#!/usr/bin/env node
// Load every entry point of the built package, as ESM and as CommonJS, on the Node that runs this file.
// CI runs it on the oldest versions that package.json#engines allows, where the test tools no longer start.
// Run after `pnpm build`.

import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";

const pkg = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
const require = createRequire(import.meta.url);
const failures = [];
let loaded = 0;

for (const [subpath, conditions] of Object.entries(pkg.exports)) {
  if (typeof conditions === "string") continue;
  const id = pkg.name + subpath.slice(1);
  const loaders = { import: () => import(id), require: () => require(id) };
  for (const [condition, load] of Object.entries(loaders)) {
    if (!(condition in conditions)) continue;
    try {
      if (Object.keys(await load()).length === 0) throw new Error("no exports");
      loaded++;
    } catch (error) {
      failures.push(`${condition} ${id}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

if (loaded === 0) failures.push("no entry point was loaded");
if (failures.length > 0) {
  console.error(`check-load: failed on Node ${process.version}:`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log(`check-load: ${loaded} entry points loaded on Node ${process.version}.`);
