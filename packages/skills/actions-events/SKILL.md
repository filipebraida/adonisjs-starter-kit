---
name: actions-events
description: 'Decide where behavior belongs in AdonisJS: action, private method, model, service, query or policy. Use when adding or removing a use case, extracting shared logic, defining transactions, wiring events and listeners, or scheduling durable workflows for mail, notifications and HTTP.'
license: MIT
allowed-tools: Read, Edit, Write, Bash, Grep, Glob
---

# Actions + events

Start with the user intent, the rule that must hold, and what must roll back together. Controllers handle HTTP (`policy → validate → action → response`). An action takes plain input, owns one use case and coordinates its transaction.

## Where does this behavior belong?

| Question                                                                                   | Decision                                                             |
| ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| Who may enter the operation?                                                               | Policy. Protect sensitive transitions even for callers outside HTTP. |
| Only reading data?                                                                         | Query.                                                               |
| Would this step disappear with one use case?                                               | Keep it in that action; use a private method if a name clarifies it. |
| Must a rule hold whenever an entity changes?                                               | Model method or invariant, regardless of caller.                     |
| Does a rule span participants with no natural entity owner, or encapsulate an integration? | A focused service in the owning module. It never calls an action.    |
| Does the effect need retry after commit?                                                   | Workflow. Decide how to schedule it below.                           |

**Deletion test:** remove one caller mentally. Would the other callers still use the same rule unchanged? If removing a feature means untangling flags in a shared class, keep the orchestration separate. Never duplicate a security invariant just to keep a file local.

**A calculation stays a function.** Export it from `services/` without a class; a class earns its place when a test must replace it (an integration, a domain operation that does I/O). The lint only reads `async` and `Promise<...>` in the signature: it misses synchronous I/O and an inferred promise, so do not take a green lint as proof that a function is pure, and do not wrap one in a class to please it.

Before extracting, read [architecture decisions and sources](references/architecture-decisions.md). For coupled writes or external effects, read [transactions and effects](references/transactions-and-effects.md).

## Dispatch or event?

First ask: **what happens to the business if this effect never runs?** Nothing: a secondary effect, schedule it after the commit. Someone can trigger it again: recoverable, make the failure visible and the retry possible. The business is left wrong: critical, a dispatch after the commit is not enough, because it is not atomic with the commit. See [transactions and effects](references/transactions-and-effects.md).

| The effect                                                                      | The action                                                                         | Canonical                                    |
| ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------- |
| One reaction, in the same module, from this action alone                        | `await XWorkflow.dispatch(plainData)`                                              | `app/auth/actions/request_password_reset.ts` |
| Another module reacts, several reactions, or several actions with the same fact | `await emitter.emit('<mod>:<event>', payload)`; each listener schedules a workflow | `app/users/actions/invite_user.ts`           |

Dispatching keeps the next step visible in the action; the event keeps modules apart. Start with the dispatch and introduce the event when the second reaction appears. A mail and its in-app notification are one reaction: two steps of one workflow. The in-process emitter has no retry, so a listener never runs the effect itself.

## Rules

- **Location**: `app/<mod>/actions/<verb_noun>.ts` — one file per action.
- **Shape**: default-export a class with a single public method `async handle(input): Promise<Result | void>`. `input` is a plain `interface`. No `HttpContext`.
- **Return or throw**: return the primary value (a model, an id, void). Throw domain exceptions from `app/<mod>/exceptions/` for expected failure paths (rate limits, permission denials, invariant violations).
- **Side effects go through a workflow**, never inline (see the table above for who dispatches it). The audit is not one of them: `auditCustom` is part of the change and runs in the action's transaction ([[auditing]]).

  | Kind                     | Example call the action must **not** make |
  | ------------------------ | ----------------------------------------- |
  | Mail                     | `mail.send(new WelcomeEmail(...))`        |
  | In-app notification      | `facteur.notification(...).send()`        |
  | SSE / realtime broadcast | `transmit.broadcast(channel, payload)`    |
  | External HTTP            | `fetch('https://api.stripe.com/...')`     |

- **Bindings** live in `app/<mod>/start/events.ts`, and only there: `emitter.on('event:name', [listeners.<mod>.<Name>Listener])` from `#generated/listeners` (a lazy import of the listener class), never an inline closure. Preload the file from `adonisrc.ts` so it wires at boot (see [[module-scaffolding]]).
- **Listeners only schedule.** `app/<mod>/listeners/<verb_object>_listener.ts` default-exports a class whose `handle(event)` calls `XWorkflow.dispatch({...})` with plain, serializable data (ids, already-translated strings), never a Lucid model. The run stores its input and the console shows it, so a credential goes by reference: see [A credential in a workflow](references/transactions-and-effects.md#a-credential-in-a-workflow). No `mail.send`, no `facteur`, no `transmit`, no DB read or write in the listener.
- **Workflows do the effect.** `app/<mod>/workflows/<verb_object>_workflow.ts` extends `BaseWorkflow` with `static workflow = { name: '<mod>.<verb-object>', version: '1' }` and a `run(ctx, input)` whose every side effect sits in its own `ctx.localStep('<name>', fn, { retries, backoff })`. Each step is checkpointed, so a retry of a failed step does not repeat the steps that already succeeded. Reload models by id inside the step. The folder is found on its own: `moduleDirs` in `config/durable.ts`, scanned by the engine at boot.
- **Dispatched steps** (`ctx.step`), for work that must run as its own unit (its own retries, its own queue, another process), are `@Step` classes in `app/<mod>/steps/` (`stepsPath` in `config/durable.ts`). A mail or a notification stays a `ctx.localStep`.
- **Controllers call actions**: `await new Action().handle(input)`. Never import another action for its helpers, even through a service.

## Repo refs

- Action shape (`.handle`, no `HttpContext`): `app/users/actions/create_user.ts`.
- Initial grants and protected role changes: `app/auth/services/role_assignments.ts`.
- Event typing (declaration merge): `app/users/types/events.ts`; binding: `app/users/start/events.ts`.
- Listener that only schedules: `app/users/listeners/send_welcome_listener.ts`. Workflow with two steps (mail + in-app notification): `app/users/workflows/send_welcome_workflow.ts`. Single-step workflow: `app/auth/workflows/send_password_reset_workflow.ts`.
- Durable config (BullMQ transport, Postgres store, embedded worker, retention of mail runs): `config/durable.ts`.

## Doc refs

- AdonisJS emitter — https://docs.adonisjs.com/guides/digging-deeper/emitter
- `@adonis-agora/durable` — the package ships its own skills in `apps/web/node_modules/@adonis-agora/durable/skills/` (`durable-workflows`, `durable-determinism`, `durable-reliability`). Read them before using anything beyond `ctx.localStep`.

## Workflow

### Create a new action

1. Create `app/<mod>/actions/<verb_noun>.ts` (e.g. `create_invoice.ts`).
2. Declare an `interface` for the input — everything the action needs, as plain values. Pass `auth` / `session` only if the action must call `auth.use(...).login(user)`.
3. Default-export a class:
   ```ts
   export default class CreateInvoice {
     async handle(input: CreateInvoiceInput): Promise<Invoice> {
       // guards, domain logic, DB writes
       // after the commit: dispatch the workflow, or emit
       return invoice
     }
   }
   ```
4. Throw domain exceptions from `app/<mod>/exceptions/` for expected failure paths.

### Emit a domain event

Only when the table above asks for one. Inside the action, at the point the side effect should trigger:

```ts
await emitter.emit('<mod>:<event>', payload)
```

Naming: `<mod>:<past-tense-verb>` — `user:registered`, `invoice:issued`, `role:changed`.

Payload: plain, serializable. Include the primary entity + whatever the listener needs. Never reach for `HttpContext` fields.

### Add a workflow (and a listener, if there is an event)

1. **Workflow** at `app/<mod>/workflows/<verb_object>_workflow.ts`:
   ```ts
   import { BaseWorkflow, type WorkflowCtx } from '@adonis-agora/durable'
   import mail from '@adonisjs/mail/services/main'

   /** What the run keeps: plain data, never the model. */
   export interface SendInvoiceInput {
     invoiceId: number
     translations: MailBasicTranslation
   }

   export default class SendInvoiceWorkflow extends BaseWorkflow {
     static workflow = { name: 'billing.send-invoice', version: '1' }

     async run(ctx: WorkflowCtx, input: SendInvoiceInput) {
       await ctx.localStep(
         'mail',
         async () => {
           const invoice = await Invoice.findOrFail(input.invoiceId)
           await mail.send(new InvoiceIssuedNotification(invoice, input.translations))
         },
         { retries: 5, backoff: 'exp', backoffMs: 1000 }
       )
     }
   }
   ```
   One `ctx.localStep` per effect (mail, notification, webhook), each with a stable name. Nothing with I/O outside a step: the body replays on every turn. Changing the steps of a live workflow means bumping `version` (see the `durable-determinism` skill).
2. **First workflow of the module?** Nothing to list: the engine finds the folder at boot. Names are unique across folders — prefix them with the module.
3. **Dispatch it** from the action, after the commit: `await SendInvoiceWorkflow.dispatch({ invoiceId: invoice.id, translations })`. Done, unless the effect needs an event: then the action emits and a **listener** dispatches, at `app/<mod>/listeners/<verb_object>_listener.ts`:
   ```ts
   import type { EventsList } from '@adonisjs/core/types'

   import SendInvoiceWorkflow from '#billing/workflows/send_invoice_workflow'

   /** Schedules the invoice mail; the workflow sends it. */
   export default class SendInvoice {
     async handle({ invoice, translations }: EventsList['invoice:issued']) {
       await SendInvoiceWorkflow.dispatch({
         invoiceId: invoice.id,
         translations,
       })
     }
   }
   ```
4. For a listener, run `pnpm ace codegen`, then **bind** it in `app/<mod>/start/events.ts`: `emitter.on('invoice:issued', [listeners.billing.SendInvoiceListener])` (`import { listeners } from '#generated/listeners'`), and make sure `() => import('#<mod>/start/events')` is in `adonisrc.ts` preloads.
5. Several listeners on the same event are fine — one per independent effect. Effects that belong together (a mail and its in-app notification) are two steps of one workflow.

### Concurrency — actions that read-then-write a sequence

When the action derives a value from the current state of a set (next `position` in a list, next `number` in a sequence, unique slug), two concurrent invocations against the same parent will both read the same max and produce a duplicate. Two-layer defense:

1. **`unique(...)` on the schema** so the DB rejects the second write. A safety net, not a UX.
2. **`db.transaction()` with `SELECT parent FOR UPDATE`** to serialize the compute-and-insert on the parent aggregate. Lock the **parent**, not the aggregated table.

```ts
async handle(input: AddItemInput): Promise<Item> {
  const item = await db.transaction(async (trx) => {
    // Lock the parent row for the length of the trx.
    await Parent.query({ client: trx })
      .where('id', input.parentId)
      .forUpdate()
      .firstOrFail()

    const last = await Item.query({ client: trx })
      .where('parent_id', input.parentId)
      .max('position as max')
      .first()

    const position = (Number((last as any)?.$extras?.max) || 0) + 1

    return Item.create(
      { parentId: input.parentId, position, ...input.payload },
      { client: trx }
    )
  })

  await emitter.emit('item:added', { item, parentId: input.parentId })
  return item
}
```

Same shape for deletes with reordering: hold the parent lock, delete, decrement the range.

Do heavy I/O (file upload, external HTTP) **outside** the transaction so the lock isn't held while bytes stream.

### Testing

One spec per layer, each in the folder that mirrors its source — see [[testing]]:

- **Action that dispatches** (`tests/unit/actions/`): one test on the test engine asserts the effect, the others stub `sinon.stub(XWorkflow, 'dispatch')`. Canonical: `app/auth/tests/unit/actions/request_password_reset.spec.ts`.
- **Action that emits** (`tests/unit/actions/`): `using fake = emitter.fake(['user:registered'])`, call the action, `fake.assertEmitted('user:registered')`.
- **Listener** (`tests/unit/listeners/`): point the workflows at a test engine (`setWorkflowEngineResolver(() => t.engine)`), call `new Listener().handle(payload)`, wait for the run it scheduled and assert its effect. Canonical: `app/users/tests/unit/listeners/send_welcome_listener.spec.ts`.
- **Workflow** (`tests/unit/workflows/`): run it on `createTestEngine()` from `@adonis-agora/durable/testing`, `assertRunStatus(t.store, runId, 'completed')`, then assert the effect (`using mails = mail.fake()`, notification row). Canonical: `app/users/tests/unit/workflows/send_welcome_workflow.spec.ts`.

## Anti-patterns

- ❌ Action takes `HttpContext` — extract the pieces it needs and pass those as plain fields.
- ❌ Action calls `mail.send(...)` / `facteur.notification(...).send()` / `transmit.broadcast(...)` directly — schedule a workflow that does it.
- ❌ An event with a single listener in the same module, emitted by a single action — dispatch the workflow from the action.
- ❌ Listener that sends the mail or notification itself, or reads/writes the DB — it has no retry; dispatch a workflow.
- ❌ Inline closure in `emitter.on(...)` — bind a listener class from `#generated/listeners`.
- ❌ A Lucid model in `dispatch(...)` input — the run stores JSON; pass the id and reload inside the step.
- ❌ I/O in a workflow's `run` outside `ctx.localStep` — it re-executes on every replay and is never checkpointed.
- ❌ Read-then-write on a computed column (next position, next sequence number) without `.forUpdate()` on the parent + `unique(...)` on the schema — the race produces duplicates.
- ❌ Business logic in the controller (`if (user.isX) { ... } await something()`) — move it to an action.
- ❌ Multiple public methods on an action — split into separate action files.
- ❌ Listener that reaches into another module's DB directly — cross-module effects should emit their own domain event from the source module and be handled by a listener that owns the destination.
- ❌ Emitting or dispatching from inside a `db.transaction(...)` — if the transaction rolls back, the effect is already on its way. Do it **after** the trx commits. The lint sees the callback of `transaction()`, not a helper called from it or a transaction opened by hand.

## Related skills

[[module-scaffolding]] · [[routes]] · [[crud]] · [[testing]] · [[mail]] · [[notifications]]
