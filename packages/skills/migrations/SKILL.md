---
name: migrations
description: 'Plan Lucid schema changes, indexes, new tables and module migrations. Check release history and the database target before choosing an in-place edit, an upgrade migration or a disposable rebuild. Regenerate the committed schema.'
license: MIT
allowed-tools: Read, Edit, Write, Bash, Grep, Glob
---

# Migrations

Standard Lucid migrations — `BaseSchema` subclasses in `app/<mod>/database/migrations/<ts>_<name>.ts` with `up()` and `down()`. Three things are specific to this starter kit:

1. **Has this migration shipped?** A fresh install reads the whole history; an existing installation only runs pending files. Editing an applied migration can leave two databases with different schemas and identical migration status. Check the project's release history independently of the local database.
2. **Migration paths are explicit per module** in `apps/web/config/database.ts` → `connections.postgres.migrations.paths`. There is no autoloader. Add the module's path when it first gets a migration ([[module-scaffolding]]).
3. **`apps/web/app/core/database/schema.ts` is auto-generated but committed** — models import their schemas from it, so `ace` cannot boot on a fresh checkout without the file. Regenerated on `migration:run` / `fresh`; commit the diff alongside the migration change. Framework-owned — never hand-edit or lint it.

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

## Leaving the seed (real data)

| Situation                                              | Decision                                                                                          |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| Unshipped starter, verified disposable DB              | Fold changes into `create_*`. Rebuild only if the original already ran.                           |
| New table                                              | Add a migration in the owning module. Review pending files and run them.                          |
| Shipped migration, retained data, or uncertain history | Add a new migration. If the target is uncertain, confirm it before executing commands that write. |

For a required field on populated rows, first allow old writers, backfill and check remaining nulls, then enforce the constraint when all writers supply it. Test both a fresh install and an upgrade from representative old rows. A code rollback does not revert schema changes. See [Parallel Change](https://martinfowler.com/bliki/ParallelChange.html).

## Repo refs

- Migration paths registration: `apps/web/config/database.ts` (`connections.postgres.migrations.paths`).
- Canonical create migration (folded pattern — `locale` column was merged into the original users create): `apps/web/app/auth/database/migrations/1737139066942_create_users_table.ts`.
- Notifications migration (published by `adonis-inertia-notifications`, then moved into the module): `apps/web/app/notifications/database/migrations/1796144913058_create_inbox_notifications_table.ts`.
- Second migration for related table: `apps/web/app/notifications/database/migrations/1783197502001_create_notification_preferences_table.ts`.
- Committed schema output: `apps/web/app/core/database/schema.ts` (auto-generated on `migration:*`; commit alongside the migration).
- Downstream memory of the convention: `feedback_starter_kit_migrations.md` (agent memory — same rule).

## Doc refs

- Lucid migrations — https://lucid.adonisjs.com/docs/migrations
- Knex schema builder (Lucid uses knex under the hood) — https://knexjs.org/guide/schema-builder.html
- AdonisJS ace `migration:*` commands — https://lucid.adonisjs.com/docs/migrations#running-migrations

## Workflow

### Add a column before first deployment on a disposable database

1. Open `app/<mod>/database/migrations/<ts>_create_<table>_table.ts`.
2. Insert the `table.<type>('column_name').nullable()` line in the appropriate section.
3. Check `pnpm ace migration:status`. If pending, run `pnpm ace migration:run`. If already applied, rebuild only on the confirmed disposable database. Seeders require `--seed` with `migration:fresh`.
4. Update the model to declare the new column.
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

- ❌ Rewriting shipped history because a local database happens to be empty.
- ❌ Running `migration:fresh` against a shared / production DB — destroys everything.
- ❌ Adding a migration and forgetting to register its module's path in `config/database.ts` — the migration file is invisible.
- ❌ Storing arbitrary JSON in a `json` column instead of `jsonb` — jsonb is queryable and indexable.
- ❌ Skipping indexes on lookup columns (`user_id`, `notifiable_id`, etc.) — expensive at scale.
- ❌ Using `id` as a string / uuid on new tables without a reason — the repo convention is `table.increments('id').primary()`.

## Related skills

[[module-scaffolding]] · [[crud]] · [[testing]]
