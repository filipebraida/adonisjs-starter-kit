import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

if (
  process.argv.includes("--functional") &&
  process.env.DB_DATABASE &&
  !process.env.DB_DATABASE.endsWith("_test")
) {
  throw new Error("Functional checks need a DB_DATABASE ending in _test");
}
const root = join(import.meta.dirname, "..");
const sandbox = mkdtempSync(join(tmpdir(), "starter-module-"));
const cwd = join(sandbox, "apps/web");
const run = (bin, ...args) =>
  execFileSync(bin, args, { cwd, stdio: "inherit" });
const generate = (...args) =>
  execFileSync(process.execPath, ["ace", "make:module", ...args], {
    cwd,
    stdio: "pipe",
  });
try {
  cpSync(join(root, "apps/web"), cwd, {
    recursive: true,
    filter: (path) =>
      !["node_modules", "tmp", "build", "storage", "coverage", "logs"].includes(
        basename(path),
      ) && !basename(path).startsWith(".env"),
  });
  for (const dir of ["node_modules", "apps/web/node_modules", "packages"]) {
    symlinkSync(join(root, dir), join(sandbox, dir), "dir");
  }
  cpSync(join(root, "apps/web/.env.example"), join(cwd, ".env"));
  // loginAs requires the same in-memory session store as the Japa suite.
  cpSync(join(root, "apps/web/.env.test"), join(cwd, ".env.test"));
  run(process.execPath, "ace", "generate:key", "--force");
  const manifest = () => readFileSync(join(cwd, "package.json"), "utf8");
  const original = manifest();
  // Match the reason: an app that fails to boot would refuse every name too.
  const refuses = (reason, ...args) =>
    assert.throws(
      () => generate(...args),
      ({ stdout, stderr }) => reason.test(`${stdout}${stderr}`),
    );
  refuses(/already registered/, "config");
  refuses(/already exists/, "auth");
  refuses(/Invalid module name/, "bad__name");
  const database = join(cwd, "config/database.ts");
  const config = readFileSync(database, "utf8");
  writeFileSync(database, "export default {}");
  refuses(/Cannot locate migration paths/, "broken", "--db");
  assert.equal(manifest(), original);
  assert.equal(existsSync(join(cwd, "app/broken")), false);
  writeFileSync(database, config);
  // The routes are written after the manifest and the dependencies: both must come back.
  const dependencies = join(cwd, "module_dependencies.json");
  const declared = readFileSync(dependencies, "utf8");
  const routes = join(cwd, "start/routes.ts");
  chmodSync(routes, 0o444);
  refuses(/EACCES.*routes\.ts/, "broken");
  chmodSync(routes, 0o644);
  assert.equal(manifest(), original);
  assert.equal(readFileSync(dependencies, "utf8"), declared);
  assert.equal(existsSync(join(cwd, "app/broken")), false);
  generate("billing");
  generate("inventory", "--db");
  generate("alerts", "--events");
  generate("purchase_orders", "--db", "--events");
  run(process.execPath, "ace", "codegen");
  run("node_modules/.bin/tsc", "--noEmit");
  run(
    "node_modules/.bin/tsc",
    "--noEmit",
    "--project",
    "app/core/ui/tsconfig.json",
  );
  run("node_modules/.bin/eslint", ".");
  if (process.argv.includes("--functional")) {
    const files = ["billing", "inventory", "alerts", "purchase_orders"].flatMap(
      (name) => [
        "--files",
        `app/${name}/tests/functional/${name}/${name}.spec.ts`,
      ],
    );
    run(process.execPath, "ace", "test", ...files);
  }
} finally {
  rmSync(sandbox, { recursive: true, force: true });
}
