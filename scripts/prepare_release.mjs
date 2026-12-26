import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parse, parseAllDocuments, stringify } from "yaml";

const root = join(import.meta.dirname, "..");
const build = join(root, "apps/web/build");
const manifest = JSON.parse(readFileSync(join(build, "package.json"), "utf8"));
// pnpm may also store a separate document for its own executable.
const docs = parseAllDocuments(
  readFileSync(join(root, "pnpm-lock.yaml"), "utf8"),
);
for (const doc of docs) if (doc.errors.length) throw doc.errors[0];
const lock = docs.find((doc) => doc.hasIn(["importers", "apps/web"]))?.toJS();
if (!lock) throw new Error("Missing apps/web lockfile importer");
const app = lock.importers["apps/web"];
// Vite already bundled the UI. Other workspace links need an explicit release strategy.
for (const project of [manifest, app]) {
  delete project.dependencies["@workspace/ui"];
  for (const group of [
    "dependencies",
    "devDependencies",
    "optionalDependencies",
  ]) {
    for (const [name, spec] of Object.entries(project[group] ?? {})) {
      if (/^(workspace|link|file):/.test(spec.version ?? spec))
        throw new Error(`Local release dependency: ${name}`);
    }
  }
}
lock.importers = { ".": app };
const workspace = parse(
  readFileSync(join(root, "pnpm-workspace.yaml"), "utf8"),
);
delete workspace.packages;
writeFileSync(join(build, "pnpm-lock.yaml"), stringify(lock, { lineWidth: 0 }));
writeFileSync(join(build, "pnpm-workspace.yaml"), stringify(workspace));
writeFileSync(
  join(build, "package.json"),
  `${JSON.stringify(manifest, null, 2)}\n`,
);
