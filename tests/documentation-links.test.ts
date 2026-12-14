import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const root = fileURLToPath(new URL("../", import.meta.url));
const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
  files: string[];
};
const repository = "https://github.com/islumina/aibridgejs/blob/main/";
const docs = ["README.md", "README_ZHTW.md", "llms.txt"];
const adapters = ["mock", "iframe", "flutter", "detect"].map((name) => `src/${name}/index.ts`);

test.each([...docs, ...adapters])("%s links to available guides", (file) => {
  const content = readFileSync(join(root, file), "utf8");
  const targets = content.matchAll(
    file === "llms.txt" ? /^- [^:\n]+: (\S+)$/gm : /\[[^\]]+\]\(([^)]+)\)/g,
  );
  for (const [, target] of targets) {
    if (!target || !/\.md$|\.txt$/.test(target)) continue;
    if (target.startsWith(repository)) {
      expect(existsSync(join(root, target.slice(repository.length))), target).toBe(true);
      continue;
    }
    if (target.startsWith("https://")) continue;
    const path = join(dirname(file), target);
    expect(existsSync(join(root, path)), path).toBe(true);
    if (docs.includes(file)) expect(manifest.files).toContain(path);
  }
});
