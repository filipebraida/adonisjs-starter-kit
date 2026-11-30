---
name: notifications
description: 'In-app notifications + realtime SSE in an AdonisJS + Inertia app. Stack: `@facteurjs/adonisjs` for the notification classes and delivery channels + `@adonisjs/transmit` for the SSE transport. Notifications persist to Postgres and push to a per-user SSE channel. Bell + unread badge in the logged-in shell. Emission goes through domain events and a durable workflow. Use when adding a new notification type, wiring a listener, adding a custom SSE channel, or debugging the bell. Trigger on: "add notification", "notify user", "SSE", "bell", "facteur", "transmit".'
license: MIT
allowed-tools: Read, Edit, Write, Bash, Grep, Glob
---

# Notifications + SSE

In-app notifications persist as rows in the `notifications` table and stream to the user's personal channel in realtime via SSE. Facteur (`@facteurjs/adonisjs`) is the framework: one `Notification<User, Params>` class per type, with a `deliverBy: { database, transmit }` config and per-channel methods (`asDatabaseMessage`, `asTransmitMessage`). Transmit (`@adonisjs/transmit`) is the SSE transport, over Redis (`config/transmit.ts`), so an event sent from one node reaches a browser held by another. Emission always goes through domain events: actions emit, a listener schedules a durable workflow, and a `ctx.localStep` of that workflow calls `facteur.notification(...).params(...).to([user]).send()` (see [[actions-events]]).

## Rules

- **A dedicated `notifications` module** owns the model, transformer, controller and routes for the bell:
  - `GET /notifications` → list + unseen count.
  - `POST /notifications/:id/read` → mark one read.
  - `POST /notifications/seen` → mark all as seen (the dot disappears; row stays "unread").
  - `POST /notifications/read` → mark all read.
- **Notification classes** live at `app/<mod>/notifications/<name>_notification.ts`, extending `Notification<User, Params>`:
  ```ts
  static options = { name: 'user-welcome', deliverBy: { database: true, transmit: true } }
  asDatabaseMessage() { return DatabaseMessage.create().setType(...).setContent({...}).setTags([...]) }
  asTransmitMessage() { return TransmitMessage.create().setContent({ kind: '...' }) }
  ```
- **User routing** via `User.notificationTargets()`:
  ```ts
  {
    database: { notifiableId: String(this.id) },
    transmit: { channel: `notifications/users/${this.id}` },
  }
  ```
  Facteur maps each channel's target automatically.
- **Emission goes through events and a workflow** — see [[actions-events]]. The workflow's step calls:
  ```ts
  await ctx.localStep('notification', async () => {
    const user = await User.findOrFail(input.userId)
    await facteur.notification(SomeNotification).params({...}).to([user]).send()
  })
  ```
  A mail and its in-app notification are two steps of the same workflow, so a mail retry never notifies twice (`app/users/workflows/send_welcome_workflow.ts`).
- **Shared prop `unseenNotifications`** (count) is computed in the Inertia middleware when a user is authenticated. It powers the bell badge on first render — the SSE stream keeps it in sync afterward.
- **Bell UI** subscribes to the per-user channel via `useNotificationsChannel(user.id, onIncoming)`, hits the endpoint to fetch the list when opened, marks-all-seen on open, marks-read on click. Its "See all" opens the full page: the same `GET /notifications`, answered as JSON to the bell and as the `notifications/index` page to a browser visit (grouped by day, with an unread slice).
- **Channel params are whole path segments.** Transmit matches channels like routes (`matchit`): `notifications/users/:id` works, `notifications/user-:id` is read as literal text, never matches, and leaves the channel unauthorized for everyone.
- **Frontend SSE client** is a lazy singleton: one `EventSource` on `/__transmit/events`, all channels multiplex through it.
- **SSE transport** — `apps/web/config/transmit.ts` uses the Redis driver, imported from `@adonisjs/transmit/transports/redis` (the bare `transports` entry also loads the MQTT driver, which needs a package the app does not have). The provider does **not** register the `/__transmit/*` routes: `app/notifications/routes.ts` calls `transmit.registerRoutes(...)` behind `auth()` and `transmit.authorize('notifications/users/:id', ...)` so each user reads only their own channel.

## Doc refs

- Facteur — https://github.com/facteurjs/facteur
- AdonisJS Transmit — https://docs.adonisjs.com/guides/digging-deeper/transmit
- SSE spec (MDN) — https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events

## Workflow

### Add a new notification type

1. **Class** at `app/<mod>/notifications/<name>_notification.ts`:
   ```ts
   import { DatabaseMessage } from '@facteurjs/adonisjs/channels/database'
   import { TransmitMessage } from '@facteurjs/adonisjs/channels/transmit'
   import { Notification } from '@facteurjs/adonisjs/types'

   export interface OrderShippedParams { orderId: number; trackingUrl: string }

   export default class OrderShippedNotification extends Notification<User, OrderShippedParams> {
     static options = { name: 'order-shipped', deliverBy: { database: true, transmit: true } }

     asDatabaseMessage() {
       const { orderId, trackingUrl } = this.params
       return DatabaseMessage.create()
         .setType('order-shipped')
         .setContent({ title: 'Your order shipped', body: `Order #${orderId}`, link: trackingUrl })
         .setTags(['order', 'shipping'])
     }

     asTransmitMessage() {
       return TransmitMessage.create().setContent({ kind: 'order-shipped' })
     }
   }
   ```
2. **Emit via event**. The action does:
   ```ts
   emitter.emit('order:shipped', { user, orderId, trackingUrl })
   ```
3. **Listener + workflow** — the listener (`app/<mod>/listeners/notify_order_shipped_listener.ts`, bound in `<mod>/start/events.ts`) only calls `NotifyOrderShippedWorkflow.dispatch({ userId: user.id, orderId, trackingUrl })`; the workflow sends:
   ```ts
   async run(ctx: WorkflowCtx, input: NotifyOrderShippedInput) {
     await ctx.localStep('notification', async () => {
       const user = await User.findOrFail(input.userId)
       await facteur
         .notification(OrderShippedNotification)
         .params({ orderId: input.orderId, trackingUrl: input.trackingUrl })
         .to([user])
         .send()
     })
   }
   ```
   Full listener/workflow wiring (folder registration in `config/durable.ts` + `adonisrc.ts`) in [[actions-events]].
4. Frontend rendering reads `content.title` / `content.body` / `content.link` from the persisted row — the bell renders every notification uniformly. `kind` on the transmit message is available for client-side filtering by type if needed.
5. Verify: a workflow spec that runs the workflow on `createTestEngine()` and asserts a notification row persisted for the user (`Notification.query().where('notifiableId', String(user.id)).where('type', '...')`) — see [[testing]].

### Custom SSE channel (not a Facteur notification)

For resource-scoped realtime (job progress, live status) that isn't a per-user Facteur notification — hardcoded channel pattern, `transmit.authorize`, broadcast from a listener → [references/custom-sse-channel.md](references/custom-sse-channel.md).

### Testing

- Endpoint test: insert rows directly via `Notification.create({...})` and hit the 4 endpoints.
- Workflow test: run it on `createTestEngine()` from `@adonis-agora/durable/testing`, with `using mails = mail.fake()` when a step also mails, then assert the `Notification` row of the user the test created. Canonical: `app/users/tests/unit/workflows/send_welcome_workflow.spec.ts`.
- Listener test: stub `XWorkflow.dispatch` with sinon and assert the plain data it received.

See [[testing]].

## Anti-patterns

- ❌ Calling `facteur.notification(...).send()` from an action or a listener — emit an event; the listener schedules a workflow; the workflow's step sends.
- ❌ Hardcoding `notifications/users/<id>` in components — use the per-user subscription hook.
- ❌ Storing render logic in the transmit message — the DB row is the durable copy; transmit is just a nudge (`{ kind: '...' }` is enough).
- ❌ Sending massive payloads over transmit — the browser refetches the list on notification; keep transmit small.

## Related skills

[[actions-events]] · [[routes]] · [[mail]] · [[layout-shells]] · [[testing]] · [[authorization]]
