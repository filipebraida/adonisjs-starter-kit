import {
  before,
  cd,
  defineConfig,
  local,
  run,
  set,
  task,
} from "@catapultjs/deploy";
import "@catapultjs/deploy/recipes/adonisjs";
import "@catapultjs/deploy/recipes/pm2";
import "@catapultjs/deploy/recipes/rsync";

set("rsync_source_path", "./apps/web/build");
// The production .env lives on the server (shared/.env); a release only links it.
set("rsync_excludes", [".env"]);
set("shared_dirs", ["storage", "logs", "tmp"]);
set("adonisjs_path", "");

task("deploy:build", async () => {
  await local("node scripts/prepare_release.mjs");
  await local("cp ecosystem.config.cjs apps/web/build/ecosystem.config.cjs");
  await local("cp compose.prod.yaml apps/web/build/compose.prod.yaml");
});
before("deploy:update_code", "deploy:build");

task("deploy:install", () => {
  cd("{{release_path}}");
  // The versions CI tested; the lockfile comes from scripts/prepare_release.mjs.
  run("pnpm install --prod --frozen-lockfile");
});

export default defineConfig({
  keepReleases: 3,

  hosts: [
    {
      name: "production",
      ssh: process.env.DEPLOY_SSH ?? "deploy@example.com",
      deployPath: process.env.DEPLOY_PATH ?? "/home/deploy/app",
      healthcheck: {
        url: "http://localhost:3333/health/live",
        retries: 10,
        delayMs: 3000,
      },
    },
  ],
});
