import { execFileSync, spawn } from "node:child_process";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { randomBytes } from "node:crypto";
// The server starts a worker. Only point it at disposable infrastructure.
if (!process.env.DB_DATABASE?.endsWith("_test") || !process.env.REDIS_PORT) {
  throw new Error(
    "Set a disposable DB_DATABASE ending in _test and a dedicated REDIS_PORT",
  );
}
await import("./prepare_release.mjs");

const root = join(import.meta.dirname, "..");
const cwd = mkdtempSync(join(tmpdir(), "starter-release-"));
const port = process.env.SMOKE_PORT ?? "43338";
let server;
try {
  cpSync(join(root, "apps/web/build"), cwd, { recursive: true });
  execFileSync("pnpm", ["install", "--prod", "--frozen-lockfile"], {
    cwd,
    stdio: "inherit",
  });
  cpSync(join(root, "apps/web/.env.example"), join(cwd, ".env"));
  server = spawn(process.execPath, ["bin/server.js"], {
    cwd,
    stdio: "inherit",
    env: {
      ...process.env,
      HOST: "127.0.0.1",
      PORT: port,
      APP_KEY: randomBytes(32).toString("hex"),
      NODE_ENV: "production",
    },
  });
  for (let attempt = 0; attempt < 60; attempt++) {
    await sleep(500);
    if (server.exitCode !== null || server.signalCode)
      throw new Error("Release exited during startup");
    const response = await fetch(`http://127.0.0.1:${port}/health/live`, {
      signal: AbortSignal.timeout(2000),
    }).catch(() => null);
    if (response?.ok) break;
    if (attempt === 59)
      throw new Error("Standalone release failed /health/live");
  }
} finally {
  if (server && server.exitCode === null && !server.signalCode) {
    const stopped = new Promise((resolve) => server.once("exit", resolve));
    server.kill();
    const timer = setTimeout(() => server.kill("SIGKILL"), 5000);
    await stopped;
    clearTimeout(timer);
  }
  rmSync(cwd, { recursive: true, force: true });
}
