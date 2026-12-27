---
name: authorization
description: 'RBAC with @adonis-agora/authz on top of AdonisJS Bouncer. Each module declares its capabilities in `<mod>/enums/capability.ts`; `config/capabilities.ts` grants them to roles in code (`roleGrants`, nothing seeded); only the user → role assignment is stored. Policies check capabilities through `#core/authz/authorizer`; the frontend reads the shared `authz` prop with `useCan` / `<Can>` from `@adonis-agora/authz-react`. Escalation is protected in depth. Use when adding a capability, gating a route, adding a policy, adding a role, or gating UI. Trigger on: "add permission", "capability", "gate route", "policy", "useCan", "role", "RBAC", "authz".'
license: MIT
allowed-tools: Read, Edit, Write, Bash, Grep, Glob
---

# Authorization

Role-based access control with [`@adonis-agora/authz`](https://github.com/DavideCarvalho/adonis-agora-authz) (DB-backed RBAC, wildcard matching) under AdonisJS Bouncer. Two kinds of role, and five moving parts:

1. **Capabilities** — each module declares its own in `app/<mod>/enums/capability.ts` as a `CAPABILITIES_<MOD>` const of `<domain>.<action>` slugs.
2. **Role grants** — `config/capabilities.ts` maps every structural role in `ROLES` to the capabilities it grants (`users.*` wildcards allowed). Read at check time from code: no seed, no screen can strip a capability the app depends on. **Institutional roles** are created on the roles page (`/roles`) and their capabilities, ticked from `vocabulary` in the same file, are stored in the authz tables; the library adds them to the code grants.
3. **Assignments** — `RoleAssignments` checks that the requested role exists before writing via the Authz store. Otherwise `assignRole` would create an unknown role.
4. **`Authorizer`** (`#core/authz/authorizer`) — `can(user, capability)` with the request's permission cache. Policies and actions inject it.
5. **Bouncer policies** — `BasePolicy` subclasses that combine a capability with ownership/state and gate the controller.

On the frontend the shared `authz` prop (`{ roles, permissions }`, built by `buildAuthzShare` in `InertiaMiddleware`) is read with `useCan(capability)` or `<Can permission="...">` from `@adonis-agora/authz-react`, wildcard-aware.

## Rules

- **Capabilities live with their module**: `app/<mod>/enums/capability.ts`, naming `<domain>.<action>` (`users.create`, `tokens.view_list`). Typed as `Capability` (`#core/authz/capability`) at the check site, so a typo is a compile error at the constant.
- **Grants live in one place**: `config/capabilities.ts` → `roleGrants`. Adding a capability without granting it means nobody has it (except via wildcards such as `users.*`).
- **Role slugs** live in `ROLES` (`app/auth/enums/role.ts`) with `ROLE_WEIGHTS` for `mainRole()` display ordering. `roleGrants` is typed `Record<Role, string[]>`, so a new role must be granted.
- **Checks go through `Authorizer.can`** in policies and actions — not `user.can()` from the mixin — so every check in a request shares one cached read.
- **Policies** subclass `BasePolicy`, use `@inject()` with `Authorizer`, live at `app/<mod>/policies/<entity>_policy.ts`. One method per gated action; `currentUser` first, resource second.
- **Gate at the controller before validating**: `await bouncer.with(EntityPolicy).authorize('method', resource?)`. Every mutation route must be gated by a policy.
- **Reading roles in lists**: `User.roles` is a read-only `manyToMany` to `AuthzRole` via `authzRolesRelation()` — `preload('roles')` / `whereHas('roles', …)` work. Use `RoleAssignments` for user management writes.
- **An operation and its target are two questions.** A capability says which operation someone may do; who may be its target is a rule of its own. An ability over an account asks both: `mayAdminister(target)` narrows the capability and never replaces it, so an administrator without the capability is refused too. Test it with one delegated capability at a time (`delegate()` in `tests/helpers/rbac.ts`): an admin holds everything and hides the mistake.
- **Impersonation is the effective identity, plus a mark.** Policies weigh the signed-in user, never the admin behind them; the audit trail names both. An ability that leaves something lasting (a password, an e-mail, a role, a token, a linked identity) takes `mark: ImpersonationMark | null` as a **required** argument and refuses when there is one: `UserPolicy.changePassword`/`manageIdentities`/`update`, `TokenPolicy.create`, `RolePolicy.manage`. The controller passes `currentImpersonation(session, user.id)`; it never decides. Stopping and signing out stay open. It is not a read-only mode: business work goes on under the target's policies. An administrator may impersonate another, with the capability; someone delegated never reaches an administrator. Both are asked again on **every** request (`ImpersonationSession.mayContinue`), so losing the role ends the impersonation.
- **A session stands until the account's `authVersion` moves.** Sessions live in the visitor's cookie, so there is no list to delete. The session guard keeps `id.version` (`SessionUserProvider`, the guard's documented extension point) and compares it on every request; `user.endSessions()` adds one in the database and closes them all. It depends on no password, so it works for an account that only signs in with a provider. The model calls it for every new password, whoever writes it: never call it again beside one. Call it yourself when another way in is taken away. Someone changing their **own** password is signed in again in the same request (`auth.use('web').login(updated)`); a recovery or an admin's reset also ends the API tokens (`User.revokeAccessTokens(trx)`). A mark in the session does not survive its owner: an impersonation ends with the admin's session, and goes back to the admin when the target's closes (`ImpersonationSession`).
- **An account and who someone is at a provider are two things.** `UserIdentity` maps the provider's own id to an account; the e-mail finds nobody's account. It changes hands, and anyone may have signed up here with an address before its owner. An identity whose e-mail already has an account opens nothing: `AuthenticateWithSocial` answers `confirm`, and `LinkIdentity` links it only with a proof, the password or, without one, the mailed link. The local password is never touched, and an identity never moves between accounts.
  - The intent waits in the visitor's session (`IdentityLinkIntent`): sealed by the framework, tied to the account, the identity and the `authVersion`, for 30 minutes. That spares a table, makes unlinking end it, and makes the mailed link worthless in any browser but the one that asked.
  - **Never take the last way in.** `UnlinkIdentity` asks for the current password, so an account without one is refused, and then closes the sessions. A new way in (another provider, a passkey) or a way to remove a password must keep that true.
  - **Forgetting a password and losing the account are two intentions.** A new password alone takes nothing from someone who linked a provider of their own. So a recovery asks: it keeps the linked identities by default, and `unlinkIdentities` takes them off in the transaction that sets the password (`ResetPassword`). When adding a way in, decide what each of the two does with it; a way in that no recovery can close is a back door. `User.unlinkIdentities` is the one place that removes and audits them. Every such change is also told to the owner (`user:access_changed`, [[mail]]).
  - An app without social sign in deletes the `UserIdentity` model, its migration, the `social.*` and `identities.*` routes and what the typecheck then points to.
- **Changing one's own access asks for the current password**: `PasswordConfirmation.confirm(user, currentPassword)`, called by the action under the lock on the user, so every entry point obeys it (`UpdatePassword`, and `UpdateUser` when someone edits themselves). It counts wrong answers per account and never logs what was typed; the failure is a field error, because a toast alone reads as a success to an Inertia form. Not asked when something else already proves control: the mailed link (recovery, invitation, the first password of a provider's account) or an administrator's own flow. The e-mail counts as access: whoever holds it recovers the account.
- **Escalation guards** are defense in depth on top of validators:
  - `createWithRole` requires `users.manage_roles` for any non-default initial role.
  - `replace` requires that capability for every actual change and throws `AdminLockoutException` on self-demotion. Unchanged roles need no extra capability or audit.
  - `requireAnotherAdmin` refuses to take the `admin` role from its last holder (`LastAdminException`), by `replace` or by `DeleteUser`, also when two removals run at once. It looks for another **account** with the role: an institutional role with the same capabilities does not count, nor would another kind of subject. The kit has no suspended accounts; an app that adds them must leave them out of that query. A new way to remove an account or a role must call it.
  - The `admin` role is given, taken and administered only by its holders. `User.mayAdminister(target)` is the one place that decides it: `UserPolicy`, `ImpersonatePolicy` and `RoleAssignments` ask it (or `isAdministrator`), and the UI gets the answer through `rowCan` and `canGrantAdmin`.
  - All use the action's transaction. An invalid profile update also rolls back its role change and audit.
- **Permission cache**: the library caches role and permission reads per request on its own (AsyncLocalStorage is on in `config/app.ts`), so every check in a request costs one read; outside a request each check reads the store. Don't pass a `cache` of your own. Grants changed mid-request apply from the next request.

## Repo refs

- Roles page: `app/auth/controllers/roles_controller.ts`, `app/auth/queries/{roles_query,roles_matrix}.ts`, `app/auth/actions/{create_role,update_role_capabilities,delete_role}.ts` (audited as `role_*` events), `app/auth/ui/pages/roles/`. Gated by `users.manage_roles`.

- Capabilities: `app/users/enums/capability.ts`, `app/auth/enums/capability.ts` (`users.manage_roles`). Roles: `app/auth/enums/role.ts`. Grants: `config/capabilities.ts`. Lib config: `config/authz.ts`.
- `Authorizer` + `Capability`: `app/core/authz/`. Policy: `app/users/policies/user_policy.ts`.
- Escalation guards: `app/auth/services/role_assignments.ts`.
- Shared `authz` prop: `app/core/middleware/inertia_middleware.ts`. Nav filtering: `app/core/ui/hooks/use_allows.ts`.
- Roles relation: `app/auth/models/user.ts` (`roles`), `app/auth/models/authz_role.ts`.
- Registries: `#generated/policies` (every `*_policy.ts`, by `indexPolicies` in `adonisrc.ts`), `app/core/abilities/main.ts` (`can` / `hasRole` Bouncer abilities).

## Doc refs

- @adonis-agora/authz — https://github.com/DavideCarvalho/adonis-agora-authz (also the skills shipped in `apps/web/node_modules/@adonis-agora/authz/skills/`)
- AdonisJS Bouncer — https://docs.adonisjs.com/guides/security/authorization

## Workflow

### Add a capability

1. Declare it in the module:
   ```ts
   // app/invoices/enums/capability.ts
   export const CAPABILITIES_INVOICES = {
     invoicesCreate: 'invoices.create',
   } as const
   ```
2. Grant it in `config/capabilities.ts` (`'invoices.*'` or the exact slug) to the roles that need it.
3. Check it in the policy:
   ```ts
   @inject()
   export default class InvoicePolicy extends BasePolicy {
     constructor(private authz: Authorizer) {
       super()
     }

     async create(user: User) {
       return this.authz.can(user, CAPABILITIES_INVOICES.invoicesCreate)
     }
   }
   ```

### Add a role

1. Add the slug to `ROLES` and a weight to `ROLE_WEIGHTS`.
2. Add its entry to `roleGrants` in `config/capabilities.ts` (the type requires it).
3. Nothing to seed: the role row is created on first assignment.

### Gate a route (mutation)

```ts
async store({ auth, bouncer, request, response }: HttpContext) {
  await bouncer.with(InvoicePolicy).authorize('create')
  const payload = await request.validateUsing(createInvoiceValidator)
  await new CreateInvoice().handle({ ...payload, executor: auth.getUserOrFail() })
  return response.redirect().toRoute('invoices.index')
}
```

Policy runs before the validator so a 403 doesn't leak field-level errors to unauthorized callers. See [[crud]].

### Gate a UI element

A screen learns what it may do from its controller, as the Inertia docs recommend: the controller asks the policies and passes booleans, per page and per record. The policy stays the only place that maps roles to permissions, and a rule about the record (nobody deletes their own account) reaches the button too.

```ts
// controller
const policy = bouncer.with(InvoicePolicy)
return inertia.render('invoices/index', {
  invoices: ...,
  can: { create: await policy.allows('create') },
  rowCan: Object.fromEntries(
    await Promise.all(rows.map(async (row) => [row.id, { update: await policy.allows('update', row) }]))
  ),
})
```

A partial reload that refreshes the records (`only: [...]`) must also list `rowCan`, or new rows show stale actions. Canonical example: `app/users/controllers/users_controller.ts` + `app/users/ui/components/users_row_actions.tsx`.

`useCan(capability)` from `@adonis-agora/authz-react` is for what is global to the app, not to one screen: the nav (set `can: CAPABILITIES_X.y` on the item and `useAllows()` filters it, see [[layout-shells]]). Never decide by role in the UI (`role === ROLES.X`); the lint rejects it.

### Escalation-safe user creation / invite

```ts
const user = await new RoleAssignments(trx).createWithRole({ email: input.email }, input.role, input.executor)
```

### Testing

```ts
const admin = await UserFactory.create()
await withRole(admin, ROLES.ADMIN) // tests/helpers/rbac.ts
```

What the role grants comes from `roleGrants`; the assignment is rolled back with the test's global transaction. Cover unauthenticated, authenticated-but-forbidden and authorized for each mutation. See [[testing]].

## Anti-patterns

- ❌ Hardcoding role or capability strings — use `ROLES.X` / `CAPABILITIES_<MOD>.x` (grants in `config/capabilities.ts` may use wildcards).
- ❌ Seeding role → permission rows — structural grants are code (`roleGrants`); a seeded grant is invisible to review and drifts per environment. Stored grants are only for institutional roles, edited on the roles page.
- ❌ Giving an institutional role the name of a structural one — `CreateRole` refuses it: the stored grants would add to the code ones.
- ❌ Calling `user.can()` in a policy instead of `Authorizer.can` — it skips the request's shared cache.
- ❌ Writing through `AuthzRole` or the authz tables directly — use `assignRole` / the store, so the lib's invariants hold.
- ❌ Gating only on the frontend — a hidden button is UX, the policy is security.
- ❌ A screen computing its own permissions with `useCan` for things a policy decides per record — pass `can`/`rowCan` from the controller.
- ❌ Removing an escalation guard "because the validator handles it" — it's defense in depth.
- ❌ Owner check via `.where('owner_id', user.id)` in a query instead of the policy.

## Related skills

[[crud]] · [[testing]] · [[actions-events]] · [[layout-shells]]
