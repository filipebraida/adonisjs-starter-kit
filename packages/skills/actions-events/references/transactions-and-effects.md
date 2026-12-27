# Decide the unit of work

Write down a failure in the middle: **if the next operation fails, which earlier writes must disappear?** Put those writes in one `db.transaction` owned by the action. A helper receiving `trx` must use it, not open an independent transaction. A single write does not need an extra wrapper by default.

## Trace the client, not the indentation

See `users/actions/update_user.ts` and `auth/services/role_assignments.ts` under `apps/web/app/`:

1. Load the target with `User.query({ client: trx })` and lock before comparing roles. A row lock serializes writers that follow the same protocol.
2. Read assignments through `authz.store.withClient(trx)`. Request-scoped permission caches are not a fresh read of writes in progress. Validate the requested role before granting it.
3. A policy checks entry. A real role change separately requires the executor's capability and cannot remove their own admin role. An unchanged role permits an ordinary profile edit.
4. Record `auditCustom` on the transaction-bound model. The audit is part of the change. A rejected profile save must undo both the assignment and its audit.
5. Return the committed result. Do not reuse a mutated instance as evidence of database state after rollback.

## Announcing success

In `users/actions/invite_user.ts` the account, grant, invite audit and token belong together. The event follows successful completion of the transaction. Do not dispatch mail or a workflow inside a transaction callback. If a caller owns a larger transaction, that caller owns post-commit scheduling too.

Durability starts when the run is stored. The commit and the dispatch are two writes: a crash or a Redis or Postgres failure between them loses the effect, and nothing in this kit recovers it. Choose by what the loss costs:

| If the effect never runs                                      | Kind        | What it needs                                                                                          |
| ------------------------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------ |
| Nobody is blocked: a notice to the admins                     | Secondary   | Dispatch after the commit                                                                              |
| Someone can ask again: the link of a password reset           | Recoverable | The same, plus a visible failure and a way to repeat it without duplicating                            |
| Money, access or a legal record is left wrong: a payment sent | Critical    | State in the database that says it is pending, an idempotent effect and a reconciliation that reads it |

Raise a critical effect with the team before writing it. Do not claim exactly-once or guaranteed delivery from `await`.

## A credential in a workflow

Before a value enters an event, a run or an audit row, ask: is it a credential or an identifier? Where will it be stored, for how long, and who can read that history?

A credential stays in its own table, never in the clear: a hash to look it up, and an encrypted copy only because the step must read it again (`encryption` with a `purpose` naming the owner; one that is never sent twice keeps the hash alone). Each copy, reader and day of life of a credential needs a reason. The run carries the **id of that issue**, and the step reads the secret right before the effect (`PasswordResetService.issuedToken`). Do not look up "the current token of this user" instead: an old run would then mail a credential issued later, for another reason. Once the token was used, replaced, revoked or expired, the step ends without sending. Prove it with a marker value: the serialized run and checkpoints must not contain it, also when the step fails.

Changing the input of a workflow that is live: the runs already stored have the old shape. Accept both while they last (`IssuedToken`), or bump `version` and drain.

## Two at once

Ask what must still be true after two of these run together, then pick the smallest guard:

| The rule                                   | Guard                                                                                         | Canonical                                |
| ------------------------------------------ | --------------------------------------------------------------------------------------------- | ---------------------------------------- |
| A credential works once                    | Lock its owner's row, read the credential **again** under the lock, revoke it with the change | `auth/actions/reset_password.ts`         |
| At most one row per owner                  | Lock the owner, plus a unique index for the writer that forgets                               | `auth/actions/request_password_reset.ts` |
| At least one holder remains                | Lock the row every removal shares (the role), then count                                      | `RoleAssignments.requireAnotherAdmin`    |
| Create if missing, and know who created it | Lock a row that always exists (the admin role), then look: the new one has no row yet         | `auth/actions/create_role.ts`            |

Take locks in one order everywhere (the user, then the role or the token), or two actions deadlock.

## A library that writes on its own connection

`useTransaction` on the model does not reach a provider that opens its own client: `User.accessTokens` (`@adonisjs/auth`) has no public way to receive one. Do not create its rows by hand or override its internals. Ending every token of an account is the exception: a plain delete by owner in a table of our own migration, so it joins the transaction that sets the password (`User.revokeAccessTokens`). For the rest, what is left is **compensation, not atomicity**: a crash between the writes leaves the first one alone. Do not call it a transaction. Order the writes so that a failure lands on the safe side, let the original error out, and log by id what could not be undone: a creation is taken back when its audit fails (`users/actions/create_token.ts`), a revocation stands (`delete_token.ts`).

## Prove it

- `auth/tests/unit/actions/reset_password.spec.ts`: fail after the last write (a listener of `audit:created` that throws) and reload the password, the token and the audit; then use one link twice at once with `contend`.

- `users/tests/unit/actions/update_user.spec.ts`: try self-demotion with a new name; then force a duplicate email after changing roles. Reload the user, assignments and audit rows.
- `users/tests/unit/actions/invite_user.spec.ts`: fail token generation and assert that the account is absent and the emitter recorded nothing.
- `auth/tests/unit/services/role_assignments.spec.ts`: verify the audit diff on success and absence of an audit on a no-op.

See [Lucid transactions](https://lucid.adonisjs.com/docs/transactions) and the [transactional outbox pattern](https://microservices.io/patterns/data/transactional-outbox.html).
