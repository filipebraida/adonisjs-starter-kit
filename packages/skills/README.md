# AI Skills

A collection of skills for AI coding assistants (Claude Code, OpenCode, Cursor, etc.) tuned to the conventions of this starter kit.

## Available Skills

- `git-commit` — semantic commits following this repo's `AGENTS.md` conventions (see [`git-commit/SKILL.md`](./git-commit/SKILL.md)).
- `module-scaffolding` — how to add a new `app/<mod>/` module end-to-end (alias, route import, dependencies, migration paths).
- `crud` — build a resource CRUD stack (route → controller → validator → policy → action → transformer → Inertia page).
- `queries` — read side: list queries (Lucid paginator) + per-concept read models composed by the controller (`Promise.all`).
- `actions-events` — action pattern (`.handle(input)`) and side effects: durable workflows do the effect, scheduled by the action or, through an event, by a listener.
- `routes` — resource vs. verb routes, registry-referenced controllers, numeric matchers, naming.
- `testing` — Japa functional + unit patterns (transactions, `using` fakes, sinon, factories, listener and workflow specs).
- `inertia` — page resolver, `<Head>`, shared props, project `<Form>` (`useForm` only with a reason), `urlFor`, formatters, modals, and the client provider tree; `references/` covers forms, router, partial reloads, pagination, shared props, layouts, SSR and generated types.
- `i18n` — two locales (`en`, `pt`), per-module JSON, `useTranslation()`, `ctx.i18n.t()`, and `User.locale` persistence.
- `layout-shells` — four coexisting shells (admin, authenticated, auth, marketing) — pages import explicitly, no runtime toggle.
- `authorization` — `@adonis-agora/authz`: per-module capabilities + `roleGrants` in code + `Authorizer` in Bouncer policies + `useCan()` from `authz-react` + escalation guards.
- `mail` — `BaseMail` classes, MJML templates via `@email.layout`, `mailContext()` for appName/appUrl.
- `design-board` — from a request in words or a prototype to the journey, the kind of screen and approved stories on the Storybook board, one per state; then the implementation. `references/screens.md` decides between list, queue, detail, wizard, modal and page.
- `help` — in-app help: Markdown articles per module, global Help center and a screen's "?" drawer, filtered by capability.
- `notifications` — `adonis-inertia-notifications` (inbox, toasts, realtime) on Facteur + Transmit, bell + unseen count via `useNotifications`, emission via events and workflows.
- `auditing` — security audit trail: `Auditable` models, `auditCustom` events, actor/IP/impersonation resolvers, Activity page.
- `attachment` — `@jrmc/adonis-attachment` v6: table-backed `@attachment` relations, converters run after the commit, `preComputeUrls`, Transformer helpers.
- `migrations` — choose between editing an unshipped schema and adding an upgrade migration; verify the target database before rebuilding.

## Structure

This package follows the [Vercel Skills](https://github.com/vercel-labs/skills) repository format.

Each skill lives in its own directory inside `packages/skills/`:

```text
packages/skills/
  README.md
  package.json
  my-skill/
    SKILL.md
    references/   # optional supporting docs the SKILL.md links to
    workflows/    # optional step-by-step recipes
```

Every skill must contain a `SKILL.md` file with YAML frontmatter:

```md
---
name: my-skill
description: What this skill does and when to use it.
license: MIT
allowed-tools: Read, Edit, Bash # optional, restrict tools the skill may call
---

# My skill

...
```

## Installation

Install or refresh skills using the [Vercel Skills CLI](https://github.com/vercel-labs/skills):

```bash
# Install the CLI
npx skills

# List available skills from this monorepo package
npx skills add ./packages/skills --list

# Install all skills globally (all agents)
npx skills add ./packages/skills --global --all

# Install a specific skill
npx skills add ./packages/skills --skill git-commit

# Install to a specific agent
npx skills add ./packages/skills --agent claude-code
```

## Installation Options

| Flag           | Description                                                        |
| -------------- | ------------------------------------------------------------------ |
| `-g, --global` | Install to user directory (`~/[agent]/skills/`) instead of project |
| `-a, --agent`  | Target specific agent (e.g., `claude-code`, `cursor`)              |
| `-s, --skill`  | Install specific skill by name (use `*` for all)                   |
| `-l, --list`   | List available skills without installing                           |
| `-y, --yes`    | Skip confirmation prompts                                          |
| `--all`        | Install all skills to all agents                                   |

## Installation Scope

- **Project** (default): installs to `./[agent]/skills/`. In this starter, commit changes to `packages/skills/` only.
- **Global** (`-g`): installs to `~/[agent]/skills/` — available across all your projects.

## Authoring a new skill

1. Create a folder under `packages/skills/<name>/`.
2. Write `SKILL.md` with YAML frontmatter (`name`, `description`, optionally `allowed-tools`).
3. Keep the SKILL.md as the entry-point index. Put deeper material under `references/` and link to it from the SKILL.
4. Add the skill to the list at the top of this README.
5. Do not repeat the API of a package that ships its own skill (`apps/web/node_modules/<package>/skills/`): give its path, and write only what this kit decided: what to choose, where it lives here, the security policy, the canonical example. A sentence that looks like the package's stays when it is a decision of the kit.
