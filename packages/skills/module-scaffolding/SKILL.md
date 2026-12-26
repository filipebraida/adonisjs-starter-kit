---
name: module-scaffolding
description: 'How to add a new module to this AdonisJS monorepo — prefer `node ace make:module`, which scaffolds and wires every touchpoint. User-invoked via /module-scaffolding when wiring a module by hand or adding a piece later.'
disable-model-invocation: true
license: MIT
allowed-tools: Read, Edit, Write, Bash, Grep, Glob
---

# Module scaffolding

Before generating a module, name the rule it owns and what could be removed with it. A new screen over existing user data usually belongs in `users`. A separate lifecycle with its own rules and permitted dependencies may justify a module. If both modules need each other, revisit ownership before expanding the dependency graph.

Every feature lives under `app/<mod>/`. Routes, preloads, aliases, module dependencies and migration paths are explicit. Client TypeScript discovers module UI and event types by glob.

## Quick start — `make:module`

The generator checks each registration before writing. Existing modules, reserved aliases and incompatible config files fail the command; fix the reported conflict before retrying:

```bash
node ace make:module <mod>                     # routes + controller + policy + ui page + texts + spec
node ace make:module <mod> --db --events
```

- `--db` — adds `database/migrations/` and registers its path in `config/database.ts`.
- `--events` — adds `start/events.ts` + `types/events.ts` and preloads events. See [[actions-events]] for when a module needs an event.

Always wired: the `#<mod>/*` alias, the `#<mod>/routes` line in `start/routes.ts`, and the module's entry in `module_dependencies.json` (`core` and `auth`). The page opens to every signed-in user: gate it with a capability when it needs one ([[authorization]]), and translate the `pt` title. Run `pnpm ace codegen`, then `pnpm verify:fast`.

## Conventions

- **Module dir tree & existing modules** — see AGENTS.md → "Where code goes". Create only the pieces you need; `routes.ts` is the only mandatory file.
- **Aliases go in** `apps/web/package.json` → `"imports"`. Add `"#<mod>/*": "./app/<mod>/*.js"`.
- **Routes are registered in** `apps/web/start/routes.ts`, one `await import('#<mod>/routes')` per module, in order. Never as a preload: Adonis imports the preloads in parallel, so the route order (and the precedence of overlapping routes) would depend on which file loads first.
- **Preloads go in** `apps/web/adonisrc.ts` → `preloads`. Add `#<mod>/start/events` if the module binds listeners, `#<mod>/start/view` if it mounts edge templates.
- **Migrations/seeders** paths append to `apps/web/config/database.ts` → `connections.postgres.migrations.paths` and `seeders.paths`.
- **Durable workflows** — a module's `workflows/` folder is found on its own: `config/durable.ts` (`workflowsPath`) reads `moduleDirs(app.makePath(), 'workflows')` (`#core/utils/module_dirs`), and the engine scans those folders at boot.
- **Lint** — `apps/web/module_dependencies.json` declares permitted imports. Use aliases even inside the same module; `eslint --fix <file>` rewrites a relative one when the target is certain. Justified exceptions belong in named blocks in `apps/web/eslint.config.js`.
- **When a boundary fails**, ask who owns the behavior before touching the lists. Move it to a common dependency, or emit an event when the other module only reacts. A new entry in `module_dependencies.json` says the module cannot live without the other.
- **Composition is not a module's business.** `composition` lists the few files that may import every module (shared props, navigation); `entrypoints`, the ones no module imports back, because through them it would depend on all. A module reaches what they carry through shared props or `#core/authz/authorizer`. `start/kernel.ts` and `config/auth.ts` are meant to be read by modules and are not entrypoints.
- **Layers** are checked at runtime imports: services, models, queries, policies, transformers and validators never import an action. `import type` passes.
- **i18n** — if the module has UI strings, drop JSON in `resources/lang/{en,pt}/<mod>.json`. Two locales are canonical; both must exist.

## Repo refs

- Routes registration: `apps/web/start/routes.ts`. Preloads registration: `apps/web/adonisrc.ts` → `preloads`.
- Import aliases: `apps/web/package.json` → `"imports"` (all `#mod/*` entries).
- Migration paths: `apps/web/config/database.ts` → `migrations.paths`.
- Generator: `apps/web/commands/make_module.ts`.
- Smallest module — just `routes.ts` + a controller; add other layers only as the module needs them.
- Full-featured module (actions, policies, transformers, migrations, seeders, tests): `apps/web/app/users/`.
- Module with events + workflows + notifications: `apps/web/app/users/start/events.ts` → `apps/web/app/users/listeners/send_welcome_listener.ts` → `apps/web/app/users/workflows/send_welcome_workflow.ts` + `apps/web/app/users/notifications/user_welcome_notification.ts`.
- Folder discovery: `apps/web/app/core/utils/module_dirs.ts`, used by `config/durable.ts` and `config/i18n.ts`.

## Workflow

### Bootstrap a new module `<mod>`

Prefer `node ace make:module <mod> [--db] [--events]` (see Quick start). The steps below are the by-hand equivalent, and what you follow to add a piece to an existing module.

1. **Create the dir tree** — only the pieces you'll actually use. `routes.ts` is the one mandatory file.
2. **Add the alias** to `apps/web/package.json`:
   ```json
   "imports": {
     ...
     "#<mod>/*": "./app/<mod>/*.js",
     ...
   }
   ```
3. **Register the routes** in `apps/web/start/routes.ts`, before the final `export {}`:
   ```ts
   await import('#<mod>/routes')
   ```
   and the **preload(s)**, if any, in `apps/web/adonisrc.ts`:
   ```ts
   preloads: [
     ...
     // add if the module emits / listens to events
     () => import('#<mod>/start/events'),
     // add if the module has edge templates
     () => import('#<mod>/start/view'),
   ]
   ```
4. **If there are migrations**, append to `apps/web/config/database.ts`:
   ```ts
   migrations: {
     paths: [
       'app/auth/database/migrations',
       'app/notifications/database/migrations',
       'app/<mod>/database/migrations',
     ],
   }
   ```
5. **If there are seeders**, append to `seeders.paths` similarly.
6. **Declare dependencies** in `apps/web/module_dependencies.json`, e.g. `"billing": ["core", "auth"]`.
7. **If it has workflows**, create `app/<mod>/workflows/` and run `pnpm ace codegen`; nothing to list. See [[actions-events]].
8. **If it has i18n keys**, create `app/<mod>/resources/lang/{en,pt}/<mod>.json`. See [[i18n]].
9. **If it has UI**, follow [[inertia]] for the page resolver and [[layout-shells]] for which shell to import.
10. **If it needs CRUD**, follow [[crud]] to fill in the controller / actions / validators / policy / transformer / tests.
11. **Run typecheck** — `pnpm typecheck` — before writing more code, so alias/preload/tsconfig wiring is verified early.
12. **If you added tables**, check the target and pending migrations with `pnpm ace migration:status` before `pnpm ace migration:run`. See [[migrations]].

### Add a route to an existing module

Just edit `app/<mod>/routes.ts`. `router.get/post/...` calls in that file are picked up because `start/routes.ts` imports the file.

### Delete a module cleanly

Remove routes, preloads, alias, migration path and dependency entries, then delete the directory. Run codegen and `pnpm verify:fast` to locate remaining references.

## Anti-patterns

- ❌ Assuming autoloader — everything is explicit. A missing alias, route import or events preload is a missing feature, not an error.
- ❌ Adding migrations without appending to `config/database.ts` — migrations won't run.
- ❌ Adding two modules with overlapping aliases (`#user/*` vs `#users/*`) — pick one.
- ❌ Copying a whole module and forgetting to update the alias references inside — every internal import in a copied module still points to the source.
- ❌ Creating `routes.ts` without importing it in `start/routes.ts` — routes silently disappear.

## Related skills

[[crud]] · [[actions-events]] · [[testing]] · [[migrations]] · [[i18n]] · [[inertia]]
