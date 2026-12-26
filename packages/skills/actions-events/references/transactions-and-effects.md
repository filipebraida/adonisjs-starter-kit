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

Durability starts when the run is stored. A crash after commit but before dispatch can still lose an effect. If loss is unacceptable, specify idempotency and a recovery mechanism such as a transactional outbox or reconciliation. Do not claim exactly-once delivery from `await`.

## Prove it

- `users/tests/unit/actions/update_user.spec.ts`: try self-demotion with a new name; then force a duplicate email after changing roles. Reload the user, assignments and audit rows.
- `users/tests/unit/actions/invite_user.spec.ts`: fail token generation and assert that the account is absent and the emitter recorded nothing.
- `auth/tests/unit/services/role_assignments.spec.ts`: verify the audit diff on success and absence of an audit on a no-op.

See [Lucid transactions](https://lucid.adonisjs.com/docs/transactions) and the [transactional outbox pattern](https://microservices.io/patterns/data/transactional-outbox.html).
