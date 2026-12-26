---
name: queries
description: 'Read-only query patterns in an AdonisJS + Inertia app — two flavors. **List queries** for CRUD tables (Lucid paginator with search + filter + sort). **Read models** for aggregate screens (dashboards, reports) with one query per business concept composed by the controller. Types live in the query file and cross to the frontend via `import type`. Trigger on: "query", "list users", "dashboard data", "read model", "fetch data", "aggregate", "read side".'
license: MIT
allowed-tools: Read, Edit, Write, Bash, Grep, Glob
---

# Queries

Put read-only data selection in `app/<mod>/queries/`. A service may use a query to enforce a rule. If a read must see uncommitted writes, accept the caller's client, as `roleExists` does in `app/auth/queries/roles_query.ts`. Keep the decision to grant a role in `RoleAssignments`.

## Two flavors — pick one, then open its reference

Choose by the question each result answers. A screen can need both: a paginated table and a total across all matching rows. Apply the same visibility constraints to both; deriving a global total from the current page gives the wrong answer.

- **List query** — a paginated CRUD table (search / filter / sort), returning `ModelPaginatorContract<Model>` for a resource `index`. → [references/list-queries.md](references/list-queries.md).
- **Read model** — an aggregate screen (dashboard, report): one query per business concept, composed by the controller with `Promise.all([...])`. → [references/read-models.md](references/read-models.md).

## Rules (both flavors)

- **Location**: `app/<mod>/queries/<verb>_<subject>.ts` — e.g., `list_users.ts`, `get_revenue_metrics.ts`.
- **Shape**: default-export a class with `async handle(input)`. `Input` is a plain `type` or `interface`. No `HttpContext`.
- **Split by business concept** — not by widget (fragmentation) and not per screen (couples the query to a UI).
- **Frontend consumes types via `import type`** from the query file. Type-only imports are stripped at build, so the frontend never bundles server code.
- **Never return raw Lucid instances to Inertia** — lists run through a Transformer variant ([[crud]]); read models return a plain object shape.

## Doc refs

- Lucid pagination — https://lucid.adonisjs.com/docs/pagination
- CQRS reads (Martin Fowler) — https://martinfowler.com/bliki/CQRS.html
- Read models in CQRS — https://learn.microsoft.com/en-us/azure/architecture/patterns/cqrs

## Testing

Use factory records inside `wrapInGlobalTransaction`. Include a row that should disappear under the filter. For sorting, insert out of order and assert the exact IDs in both directions, then test a tie across a page boundary. `app/users/queries/list_users.ts` orders by `id` after the chosen column so equal names have a stable order. See [[testing]].

## Related skills

[[crud]] · [[inertia]] · [[actions-events]] · [[testing]] · [[authorization]]
