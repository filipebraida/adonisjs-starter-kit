---
name: migrations
description: 'Plan Lucid schema changes, indexes, new tables and module migrations. In this starter a change to an existing table edits its create_* migration; in a project with a deployed database it is a new migration. Use before touching any migration. Regenerate the committed schema.'
license: MIT
allowed-tools: Read, Edit, Write, Bash, Grep, Glob
---

# Migrations

Standard Lucid migrations — `BaseSchema` subclasses in `app/<mod>/database/migrations/<ts>_<name>.ts` with `up()` and `down()`. Three things are specific to this starter kit:

1. **Which repository is this?** The starter and a project started from it follow opposite rules. See the next section before touching a file.
2. **Migration paths are explicit per module** in `apps/web/config/database.ts` → `connections.postgres.migrations.paths`. There is no autoloader. Add the module's path when it first gets a migration ([[module-scaffolding]]).
3. **`apps/web/app/core/database/schema.ts` is auto-generated but committed** — each model extends its table's class (`User extends compose(UserSchema, ...)`), so `ace` cannot boot on a fresh checkout without the file. Plain columns live there; the model keeps only relations, hooks, methods and the columns it redeclares for a narrower type or `serializeAs: null`. It is in `boundaries.composition`, so a generated type may come from any module. Regenerated on `migration:run` / `fresh`; commit the diff alongside the migration change. Framework-owned — never hand-edit it.

## The starter, or a project with a database

**The starter itself** (`adonisjs-starter-kit`) has no database to preserve, and being public on GitHub does not give it one. Its migrations describe the schema as it is now, not how it got there:

- A column, index, constraint or foreign key of an existing table: edit that table's `create_*`.
- A new table: a new `create_*`.
- Never an `alter_*`, and never a step that converts old rows: here they only exist because the starter changed.
- No raw SQL for what the schema builder can declare.
- Then rebuild a disposable database and commit the regenerated `schema.ts`.

**A project derived from it** follows this only until its first deployment. From then on an applied migration is history: editing it leaves two databases with different schemas and the same migration status. When the starter folds a change into a `create_*`, a deployed project does not copy that edit; it writes its own new migration, with whatever its rows need (below).

Not sure which one you are in? Look for a deployment, not for commits, and ask before running anything that writes.

## Rules

- **Location**: `app/<mod>/database/migrations/<unix-ms-timestamp>_<name>.ts`. Filename shape mirrors `ace make:migration` output.
- **`up()` builds the table** using `this.schema.createTable(...)` with knex-style builders. Include `id` primary first, business columns next, `created_at` (not null) and `updated_at` (nullable) at the bottom, plus any indexes.
- **`down()` reverses this migration only.** Drop a table only if this migration created it. Removing a column cannot restore the values it held.
- **`migration:fresh` is destructive** — drops every table, re-runs every migration. Never on shared / production DB.
- **`migration:run` runs pending files.** Inspect their `up()` methods first: a pending migration can itself drop data.
- **Migration paths**: append `'app/<mod>/database/migrations'` to `apps/web/config/database.ts` when the module first gets a migration. Same for seeder paths (`seeders.paths`).
- **Postgres types**: `text` for strings without hard limits, `jsonb` for JSON payloads (not `json` — `jsonb` is queryable and indexable), `timestamp` for datetimes.
- **Indexes**: declare with `table.index([...])` in the same migration. For lookup columns (`user_id`, `tenant_id`, `notifiable_id`), always add.
- **Cross-module FKs live with the table's owner.** An `alter_table` or foreign-key column on another module's table belongs in that module's migration, not yours. If ownership is muddy, add a join table in your own module instead — don't reach into a table you don't own.

## With real data (a deployed project)

| Situation                                             | Decision                                                                                          |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| The starter, or a project never deployed              | Fold changes into `create_*`. Rebuild the disposable database if the original already ran.        |
| New table                                             | Add a migration in the owning module. Review pending files and run them.                          |
| Deployed project, retained data, or uncertain history | Add a new migration. If the target is uncertain, confirm it before executing commands that write. |

For a required field on populated rows, first allow old writers, backfill and check remaining nulls, then enforce the constraint when all writers supply it. Test both a fresh install and an upgrade from representative old rows. A code rollback does not revert schema changes. See [Parallel Change](https://martinfowler.com/bliki/ParallelChange.html).

## Repo refs

- Migration paths registration: `apps/web/config/database.ts` (`connections.postgres.migrations.paths`).
- Canonical create migration (folded pattern — `locale` column was merged into the original users create): `apps/web/app/auth/database/migrations/1737139066942_create_users_table.ts`.
- Notifications migration (published by `adonis-inertia-notifications`, then moved into the module): `apps/web/app/notifications/database/migrations/1796144913058_create_inbox_notifications_table.ts`.
- Second migration for related table: `apps/web/app/notifications/database/migrations/1783197502001_create_notification_preferences_table.ts`.
- Committed schema output: `apps/web/app/core/database/schema.ts` (auto-generated on `migration:*`; commit alongside the migration).

## Doc refs

- Lucid migrations — https://lucid.adonisjs.com/docs/migrations
- Knex schema builder (Lucid uses knex under the hood) — https://knexjs.org/guide/schema-builder.html
- AdonisJS ace `migration:*` commands — https://lucid.adonisjs.com/docs/migrations#running-migrations

## Workflow

### Change a table of the starter

1. Open `app/<mod>/database/migrations/<ts>_create_<table>_table.ts`.
2. Insert the `table.<type>('column_name').nullable()` line in the appropriate section.
3. Check `pnpm ace migration:status`. If pending, run `pnpm ace migration:run`. If already applied, rebuild only on the confirmed disposable database. Seeders require `--seed` with `migration:fresh`.
4. Redeclare the column in the model only for its own type or options: a secret needs `@column({ serializeAs: null })`, which the generator adds only to `password`.
5. Commit the regenerated `app/core/database/schema.ts` alongside the migration.

### Add a wholly new table

1. Create `app/<mod>/database/migrations/<ts>_create_<name>_table.ts` following the shape:
   ```ts
   import { BaseSchema } from '@adonisjs/lucid/schema'

   export default class extends BaseSchema {
     protected tableName = 'invoices'
     async up() {
       this.schema.createTable(this.tableName, (table) => {
         table.increments('id').primary()
         table.integer('user_id').notNullable().index()
         table.integer('amount_cents').notNullable()
         table.text('currency').notNullable()
         table.timestamp('created_at').notNullable()
         table.timestamp('updated_at').nullable()
       })
     }
     async down() { this.schema.dropTable(this.tableName) }
   }
   ```
2. Append the module's migration path to `config/database.ts` if this is the module's first migration.
3. Check `pnpm ace migration:status`, review pending changes and run `pnpm ace migration:run`.

### Rebuild the local DB from scratch

```bash
pnpm ace migration:fresh
```

Drops all tables, re-runs every migration. Regenerates `app/core/database/schema.ts` — commit the diff alongside the migration change.

### Check migration status

```bash
pnpm ace migration:status
```

Lists every migration file and whether it's applied.

## Anti-patterns

- ❌ In the starter: an `alter_*` migration, or a data conversion between two of its own versions.
- ❌ In a deployed project: rewriting an applied migration because a local database happens to be empty.
- ❌ Running `migration:fresh` against a shared / production DB — destroys everything.
- ❌ Adding a migration and forgetting to register its module's path in `config/database.ts` — the migration file is invisible.
- ❌ Storing arbitrary JSON in a `json` column instead of `jsonb` — jsonb is queryable and indexable.
- ❌ Skipping indexes on lookup columns (`user_id`, `notifiable_id`, etc.) — expensive at scale.
- ❌ Using `id` as a string / uuid on new tables without a reason — the repo convention is `table.increments('id').primary()`.

## Related skills

[[module-scaffolding]] · [[crud]] · [[testing]]
