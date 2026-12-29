# Agent instructions

AdonisJS 7 + Inertia/React 19 starter kit, pnpm monorepo. The app is `apps/web`; shared UI primitives are `packages/ui`; agent skills are `packages/skills`.

## Hard rules

- **Copy the closest existing example.** The repo is consistent: search for the pattern first, then mirror it. Do not invent a new shape.
- **Minimal diff.** No unrelated refactors, renames or import reshuffles. If the task grows, ask before expanding it.
- **Never `eslint-disable`.** A justified exception is a named block in `apps/web/eslint.config.js` with a comment saying why.
- **Import code by alias** under `app/`, including same-module imports and reexports. Relative paths are for assets (images, fonts, styles). `eslint --fix <file>` writes the alias when the target is certain; otherwise choose it yourself.
- **English** for identifiers, files, routes, comments and spec titles. User-facing text only through i18n keys, in every locale (`en`, `pt`).
- **Comments only for a non-obvious why** (a hidden constraint, an invariant, a workaround). Never narrate what the code does.
- **Prefer editing an existing file** to creating one. No README or doc files unless asked.
- **Git:** never commit or push unless asked; never `--no-verify`, `git push --force`, `git reset --hard`, or amend a pushed commit. Full workflow: `packages/skills/git-commit/SKILL.md`.
- **Done means verified:** `pnpm typecheck && pnpm lint`, then the narrowest relevant spec, then `pnpm test`. If a command cannot run (no database, no network), stop and report its output; do not claim completion.

## Commands

Run from the repo root.

| Command                                         | What it does                                                                                                                                   |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`                                      | Dev server on `:3333` (hot reload + Vite HMR)                                                                                                  |
| `pnpm test`                                     | Full Japa suite on its own `app_test` database, recreated and migrated first; needs the compose Redis (durable keys under `durable-test`)      |
| `pnpm typecheck` / `pnpm lint`                  | Required before saying done                                                                                                                    |
| `pnpm verify:fast` / `pnpm verify`              | Typecheck + lint; full verification adds the Japa suite. CI runs `pnpm build` separately.                                                      |
| `pnpm verify:module`                            | Generate four modules in a temporary copy and check codegen, types and lint. Add `--functional` with a migrated disposable DB and Redis.       |
| `pnpm test:stories`                             | Every Storybook story rendered in Chromium, with its `play`                                                                                    |
| `pnpm ace <cmd>`                                | Adonis CLI (`pnpm --filter web exec node ace <cmd>`)                                                                                           |
| `pnpm ace codegen`                              | Regenerates the committed `.adonisjs/`; CI fails when it is stale                                                                              |
| `pnpm ace make:module <name> [--db] [--events]` | Creates a module, alias, route registration and dependency entry. Flags add migrations and event bindings.                                     |
| `pnpm infra:up` / `infra:down`                  | Postgres 18, Redis, Mailpit and pgAdmin via compose; host ports follow `DB_PORT`, `REDIS_PORT`, `SMTP_PORT`, `MAILPIT_UI_PORT`, `PGADMIN_PORT` |

## Where code goes

**Keep features easy to delete.** Keep orchestration and its transaction in the action. Put an entity's invariants on its model. Extract a service for a cohesive operation with no natural entity owner or a technical integration. Share business rules that must stay identical, not similar-looking steps. Before extracting, use the deletion test in `packages/skills/actions-events/references/architecture-decisions.md`.

Every bounded context is a module at `apps/web/app/<mod>/`, aliased `#<mod>/*`. Modules: `core`, `auth`, `users`, `notifications`, `help`, `analytics`, `marketing`. `core`, `auth` and `notifications` are infrastructure: the layouts and the workflows of other modules count on them. The others can be deleted; the typecheck then lists what still points to them (`config/auth.ts` holds the pages after sign-in and sign-out).

| Thing                            | Place                                                                                                                                                                                                                       | Shape                                                                                                |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Use case                         | `actions/<verb>_<object>.ts`                                                                                                                                                                                                | class with one public `handle(input)`; never imports another action                                  |
| HTTP entry                       | `controllers/<name>_controller.ts`                                                                                                                                                                                          | resource methods only, or one `handle()` named `<verb>_<object>` (a page may be a noun: `dashboard`) |
| Read side                        | `queries/`                                                                                                                                                                                                                  | read-only Lucid query classes                                                                        |
| Authorization                    | `policies/<entity>_policy.ts`                                                                                                                                                                                               | extends `BasePolicy`, checks capabilities via `#core/authz/authorizer`                               |
| Validation                       | `validators/<entity>.ts`                                                                                                                                                                                                    | VineJS, one file per entity                                                                          |
| Side effect (mail, notification) | `workflows/<verb_object>_workflow.ts`                                                                                                                                                                                       | durable workflow, one `ctx.localStep` per effect; dispatched by the action or by a listener          |
| Reaction to an event             | `listeners/<verb_object>_listener.ts`                                                                                                                                                                                       | only schedules a workflow                                                                            |
| Events                           | `types/events.ts` + `start/events.ts`                                                                                                                                                                                       | `EventsList` merge + emitter wiring                                                                  |
| Page                             | `ui/pages/**.tsx`                                                                                                                                                                                                           | renders `<Head>`, picks its layout shell by import                                                   |
| Component / hook                 | `ui/components/`, `ui/hooks/`                                                                                                                                                                                               |                                                                                                      |
| Layout shell                     | `ui/layouts/<shell>.tsx`                                                                                                                                                                                                    | the chrome a page wraps itself in (`core/ui/layouts/admin.tsx`); see `layout-shells`                 |
| Translations                     | `resources/lang/<locale>/<file>.json`                                                                                                                                                                                       | the file name is the key prefix: `errors.json` → `errors.*`                                          |
| Spec                             | `tests/unit/<layer>/`, `tests/functional/<area>/`                                                                                                                                                                           | `<name>.spec.ts`                                                                                     |
| Also                             | `models/`, `mixins/`, `services/`, `steps/` (dispatched durable steps), `exceptions/`, `enums/`, `transformers/`, `middleware/`, `mails/`, `notifications/`, `audit_resolvers/`, `database/{factories,migrations,seeders}/` |                                                                                                      |

Only `core` has `utils/` (the one utils of the app), `authz/` and `hooks/`.

## Invariants the tools rely on

- **Dependencies between modules:** `apps/web/module_dependencies.json` lists allowed imports. `core` imports no module; `auth` imports only `core`. ESLint checks static paths, including literal `import()` calls and reexports.
- **Composition and entrypoints** (`apps/web/eslint.config.js`): a `composition` file may import every module (the shared props, `core/ui/app/navigation.ts`). An `entrypoints` file is one no module imports back, except for its types (`config/capabilities.ts`, the Inertia middleware, `app.tsx`, `ssr.tsx`). Adding a file to either list is a design decision, not a lint fix.
- **Names and places feed generated files.** Nothing errors when they are wrong; the entry is just missing. After adding one, run `pnpm ace codegen`:
  - `*_controller.ts` and `*_transformer.ts` are indexed into `#generated/controllers` and the shared props.
  - `*_policy.ts` is indexed into `#generated/policies`, the Bouncer registry.
  - `*_listener.ts` is indexed into `#generated/listeners`, which `start/events.ts` binds.
  - Pages under `ui/pages/` are typed as `<mod>/<path>`.
  - The English translation files type the keys of `t()`.
- **Transformer variants** are `for<Screen>` (`forList`, `forEdit`, `forSharedProps`) over `toObject()`, used as `Transformer.transform(x).useVariant('forEdit')`.
- **Side effects never run in an action:** a workflow does the effect, and the action schedules it after the commit. One reaction, in the same module, from this action alone: `XWorkflow.dispatch(...)` (`auth/actions/request_password_reset.ts`). Any other case (another module reacts, several reactions, several actions with the same fact): emit an event, whose listeners schedule the workflows (`users/actions/invite_user.ts`).
- **Every mutation route is gated by a policy**, before validation.

## UI layers

- `@workspace/ui/*` (`packages/ui`): headless shadcn/Radix primitives. They know nothing of the app. They never hold a translation key (texts are props with English defaults). A shape they lack becomes a variant there (`Button shape="pill"`, `Badge size="count"`), not a `className` override.
- `#core/ui/*`: Inertia-aware wrappers. Inside pages, import from here first: `Form`/`Field`/`FieldError` (errors by field name), `DataTable` (labels from `t`), `useTranslation` (typed keys), `useFlashToasts`.
- Dates and numbers go through `#core/ui/format/*`; internal URLs come from `urlFor` or `<Link route>`.
- **Design first:** `DESIGN.md` says who the product is for and what it values. A request for a screen starts from what the person comes to do (`design-board` skill, which says how much to read).
- **Design board:** before building or changing a screen, read the rules in `apps/storybook/stories/` (`foundations/foundations.mdx`, `forms/rules.mdx`, `content/list_page.stories.tsx`). A screen is assembled from those patterns; a missing piece is added to the board first, then used.
- **The rules that drift most:** one primary button per area (page, modal, section); every list has an empty state with the next action; shape, color and motion come from the piece and its variants, never `className`; every state is designed (empty, error, no permission, long text), not only the happy path.
- **Verify a screen** with a story in `apps/storybook/stories/screens/`, one per state; a page that searches or saves answers its visits with `inertiaRoute`. `pnpm storybook` serves it on `:6006`; `pnpm test:stories` runs every story in Chromium (CI does too), and an interaction worth keeping becomes the story's `play`.

## Skills

Load the matching skill before working. The source is `packages/skills/`; install or refresh with `npx skills add ./packages/skills --agent <agent>`. If a local install disagrees with the source, follow the source.

Some packages ship a skill of the version installed, at `apps/web/node_modules/<package>/skills/`. Agents do not discover it by themselves: after the kit's skill, read the package's before using an option of `adonis-inertia-modal`, `adonis-inertia-notifications`, `@adonis-agora/durable`, `@adonis-agora/authz`, `@jrmc/adonis-attachment` or `@filipebraida/adonis-auditing`. An ESLint error of an `adonis/` rule is explained in `apps/web/node_modules/@filipebraida/eslint-config-adonis/docs/rules/`. The kit's skill wins where they differ. Leave their skills unapproved in `pnpm approve`: it links them into `.claude/skills/`, which may itself be a link to `packages/skills/`.

| Task                                                          | Skill                |
| ------------------------------------------------------------- | -------------------- |
| New module                                                    | `module-scaffolding` |
| Full CRUD screen                                              | `crud`               |
| Routes, matchers, naming                                      | `routes`             |
| Lists, filters, dashboards                                    | `queries`            |
| Actions, events, listeners, workflows                         | `actions-events`     |
| Specs, fakes, factories                                       | `testing`            |
| Pages, `<Form>`, shared props, modals                         | `inertia`            |
| Which screen or surface, design rules, empty states           | `design-board`       |
| Help articles, the "?" of a screen                            | `help`               |
| Translations                                                  | `i18n`               |
| Which layout shell                                            | `layout-shells`      |
| Capabilities, policies, `useCan`                              | `authorization`      |
| Audit trail, Activity page                                    | `auditing`           |
| Emails                                                        | `mail`               |
| In-app notifications, SSE                                     | `notifications`      |
| File uploads                                                  | `attachment`         |
| Schema changes (edit the `create_*` here, or add if deployed) | `migrations`         |
| Commits                                                       | `git-commit`         |

## Gotchas

- `pnpm dev` may already be running on `:3333`, on the developer's database. For a throwaway server, use another `PORT` and your own `DB_*`.
- A disposable copy of the repo gets its own `pnpm install --frozen-lockfile`. Never symlink `node_modules` to another checkout: pnpm installs through the link and breaks it (`testing` skill).
- `.claude/settings.json` denies reading `.env` and asks before `git push`. A headless run (`claude -p`) cannot answer an ask, so an unattended pipeline that pushes must override that rule.
- The starter has no deployed database: a change to an existing table edits its `create_*` migration, and only a new table gets a new file. A derived project that is deployed does the opposite (`migrations` skill).
- `app/core/database/schema.ts` and `.adonisjs/` are generated but committed: regenerate them, never edit them by hand.
- `Model.query().update()` / `.delete()` skip the audit trail; write through the model when the change must be audited. The lint reports the direct form on `Auditable` models; an exception is a decision, see the `auditing` skill.
- The commit hook runs ESLint with a cache, on the staged files only: a model that becomes `Auditable` does not recheck the files that write to it. `pnpm lint` and CI run without the cache.
- The inbox's own routes (`/_notifications/*`, mounted by `router.notifications()` in `app/notifications/routes.ts`) belong to the package, not a controller of the kit: they need a signed-in user and act only on that user's inbox, so no policy gates them.
- The console of the durable workflows (`/workflows`, `config/durable_dashboard.ts`) belongs to the library, not an Inertia page: the admin menu opens it as an external link, and the config's `authorize` gates it by `workflows.view`, not a policy.
- `lefthook` runs Prettier + ESLint on staged files at commit and the typecheck at push.
- Adding a shadcn component: `pnpm dlx shadcn@latest add <name> --cwd packages/ui`. Then point its `import { cn } from "cn"` back to `@workspace/ui/lib/utils`. `select` is maintained by hand because it portals into the open modal, so don't overwrite it.
- Deploy is `deploy.ts` (Catapult + PM2, `compose.prod.yaml`). A release installs the versions of the repository's lockfile (`scripts/prepare_release.mjs`), migrates the database, then checks `/health/live`. `deploy:rollback` does not undo migrations.
