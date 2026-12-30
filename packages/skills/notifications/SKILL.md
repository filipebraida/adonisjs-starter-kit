---
name: notifications
description: 'Choose between transient feedback, persistent inbox items, mail and resource-scoped SSE in AdonisJS + Inertia. Use for Facteur delivery, Transmit, notification preferences, actions, categories, toasts, bell, browser alerts, retries and debugging missing notifications.'
license: MIT
allowed-tools: Read, Edit, Write, Bash, Grep, Glob
---

# Notifications (inbox, toasts, realtime, alerts)

## The package's API is not here

The inbox, the bell and the toasts are `adonis-inertia-notifications`, which ships its own skill and docs, of the version installed. For an option, a method, a prop or a behaviour of the package, read (from the repo root):

`apps/web/node_modules/adonis-inertia-notifications/skills/adonis-inertia-notifications/SKILL.md`

It says which page of `docs/` answers each task; `docs/...` below means that package's folder. Nothing loads it by itself, and it is only there after `pnpm install`. Its setup steps are already done here. This skill holds what the package cannot know: what this kit chose, where it lives and which file to copy. Where the two differ (a send from a controller, `errorToasts`, `useForm`), follow this one.

## What should the recipient be able to do later?

| Need                                           | Choose                                                                                                                                                 |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Confirm an action on the current screen        | Flash or toast. A successful save rarely needs an unread item.                                                                                         |
| Find a message after signing in again          | A Facteur inbox notification: stored, and pushed over Transmit.                                                                                        |
| Follow one thing as it progresses              | One keyed item: `.key()` sent again comes back on top and unread; `inbox.update(target, key, message)` changes it in place. `docs/sending/repeats.md`. |
| Reach someone outside the app                  | Mail. Decide whether delivery follows channel preferences with [[mail]].                                                                               |
| Watch a resource change while its page is open | [Authorized resource SSE](references/custom-sse-channel.md). Reload the authoritative state on reconnect.                                              |

Count independent reactions, not channels. Password reset schedules one workflow with mail and inbox steps. Registration has independent welcome and team reactions: `app/users/start/events.ts` binds two listeners. See [[actions-events]].

## Rules

- **Notification classes** live at `app/<mod>/notifications/<name>_notification.ts`, with `deliverBy: { inbox: true }` and an `asInboxMessage()` that **ends in `.from(this)`** (without it the channel throws `E_INBOX_MISSING_TYPE` and nothing is stored). Canonical: `app/users/notifications/user_welcome_notification.ts`. Give it a `.category()` of `config/inbox.ts`, and `.once(...)` when the send may be retried or repeated.
- **Send from a durable workflow step**, never from an action or a listener (kit convention: side effects only in workflows). A mail sent with `mail.send` and its in-app item are two steps of the same workflow, so a mail retry never notifies twice (`app/users/workflows/send_welcome_workflow.ts`).
- **One class on two channels** (`withInboxRules()`, the same rules for the inbox and Facteur's `mail`) is sent **one channel to one recipient per step**. Canonical: `app/users/workflows/notify_member_invited_workflow.ts`.
  - A `recipients` step checkpoints who is told, then `inbox:<id>` and `mail:<id>` for each, every send taking `.via({ <channel>: true })` and `.throwOnError()`.
  - Only the mail steps retry (`{ retries: 5, backoff: 'exp', backoffMs: 1000 }`), so a mail provider outage never stores the in-app item twice.
  - The body catches a step that failed past its retries (rethrowing `isWorkflowControlFlowSignal` errors), logs it and goes on: one refused address fails neither the run nor the others' notices.
  - The log line and the error a step throws carry identifiers only: the recipient, the subject, the channel and a `reason` with the error's `name`, `code` and numeric `responseCode`. Never the error itself: an SMTP refusal carries the recipient's address, and the run keeps what a step throws.
  - Recipients are chosen by capability (who may open the page the notice links to), never by role name.
  - **A manual re-run of a completed step** (the workflows console, or durable recovering a crash mid-step) repeats that one send: a mail goes out again (Facteur mail has no idempotency key), an inbox row collapses into the same one, back on top and unread with its toast.
- **A burst is one row**: `app/users/notifications/member_invited_notification.ts` (`group`, `actor`, `collapse`, a title with `{actors}` and `{count}`, the number of actors). The inbox collapses, the mail does not: ten invitations are one row and ten mails to an administrator. A high-volume notification that mails is a case for digests (off in the kit).
- **`critical: true`** is for what must pop up even while the person paused: `app/auth/notifications/password_reset_requested_notification.ts`.
- **A failed dispatch** of a notice is logged by its listener and never fails the committed change.
- **Hardcode no channel name and no `/_notifications` url** in a component: the shared `inbox` prop carries them (`useNotifications().url`, `channel`), or `urlFor('inbox.*')`.

## Where the kit wires it

| Piece                                  | File                                                                                                                                                                                                                                                                                 |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Who receives, and on what              | `app/auth/models/user.ts`: `withInbox()`, `notificationTargets()` (a new channel adds its target), `toInboxActor()`. `user.inbox()` is the owner-scoped query, handy in specs                                                                                                        |
| Channels                               | `config/notifications.ts` (Facteur's), `config/inbox.ts` (the package's: categories, tabs, preferences, pause)                                                                                                                                                                       |
| Routes                                 | `app/notifications/routes.ts`: the page is `notifications.index`; the package's JSON API is registered `as: 'inbox'` so the names do not clash. It also owns `transmit.registerRoutes(...)` behind `auth()`, and closes the open streams on shutdown, or they would hang the process |
| Shared props and server toasts         | `app/core/middleware/inertia_middleware.ts` (`shareInbox`, `flashToasts`); `toast_middleware` in `start/kernel.ts`, after the session                                                                                                                                                |
| Browser client, texts, icons, provider | `app/core/ui/app/notifications.tsx`                                                                                                                                                                                                                                                  |
| The two entries                        | `app/core/ui/app/app.tsx` and `ssr.tsx`: the same `<NotificationsRoot>` around `<App>`, with `<Toaster />` after it                                                                                                                                                                  |
| The bell                               | `core/ui/layouts/authenticated.tsx` and `admin.tsx`. The TabBar's badge reads `useCounts()`: `useNotifications()` would bring the lists into every page                                                                                                                              |
| The page                               | `app/notifications/ui/pages/index.tsx`, from `inbox.page(ctx)` in its controller                                                                                                                                                                                                     |
| The preferences                        | The Notifications section of `app/users/ui/pages/settings.tsx`; `SettingsController` passes the table in the request's language                                                                                                                                                      |
| Cleaning up                            | `app/notifications/workflows/prune_inbox_workflow.ts`, on a schedule of the embedded worker: no cron                                                                                                                                                                                 |
| Transport                              | `config/transmit.ts` (Redis)                                                                                                                                                                                                                                                         |

- **Categories and preferences** (`config/inbox.ts`): a category is a filter chip, a row of the preferences table and, for `team`, a tab. `account` is `locked` (security notices always reach the person); `team` can be turned off per channel. A new category needs its label (`notifications.categories.*`) and description (`notifications.descriptions.*`) in both locales; a new channel its label (`notifications.channels.*`) and a target in `notificationTargets()`. A channel other than the inbox follows the person's choice only through `withInboxRules()`.
- **Texts**: the package's own, in English and Brazilian Portuguese, picked in `labelsFor()` of `notifications.tsx`; the kit keeps no copy. A new kit locale needs a table there. The kit's own keys are in `app/notifications/resources/lang/`.
- **Tables**: the package's own migrations, in `app/notifications/database/migrations/`. Never edit them: a spec compares them with the package's stubs, so an upgrade that changes one fails there; copy the new stub (see [[migrations]]). They are listed in `schemaGeneration.excludeTables` of `config/database.ts`: no generated schema class, read them through `user.inbox()`.
- **Off in the kit**, each a commented line of `config/inbox.ts` that names its page: web push, digests and notification hours, announcements, throttle. Turning one on is that page's setup, **plus here**: its migration (`node ace configure adonis-inertia-notifications` writes the missing ones: keep the one of the feature, delete the others) and its tables in `excludeTables`. Digests also need a scheduled sender (a durable workflow) and a default `from` in `config/mail.ts`; announcements need `DeleteUser` to forget a deleted user's states; throttle needs a shared store.

## Toasts

- **Browser**: `import { toast } from '#core/ui/app/toast'`, the kit's one re-export, then `toast.success(title, { description })` (`app/users/ui/components/tokens_section.tsx`), for what happens in the browser alone: the result of a request is the server's to tell. Never the package's path in a page, never markup of your own, never a second `<Toaster>`: a page-modal gets the root one, which stays usable above it. Its look changes through the tokens (`--color-toast-*`, `--radius-toast`), its place in `core/ui/components/toaster.tsx`.
- **Two ways from the server, never both for one message**:
  - `session.flash('error' | 'success', text)`, already translated, is the default for the result of a mutation: the guest forms show it inline, and the signed-in shells toast it through `useFlashToasts()`.
  - `ctx.toast.*` for what a flash has no room for: a description, an action, a warning, a JSON answer, a page whose shell may not toast the flash. It takes a **translation key** with `.values({ ... })` (not `ctx.i18n.t(...)`, which would be translated twice). Canonical: `app/help/exceptions/help_article_not_found_exception.ts`.
- **Failed requests toast by themselves**: `translateNotifications()` turns `errorToasts` on. A request answered without an Inertia page (403, 404, 419, 429, 5xx), or not at all, shows one toast; in development a 5xx keeps Inertia's dialog, with the AdonisJS error page. 422 never toasts. The 5xx text says that the outcome is unknown, because it may come after the commit. `errorToasts.network` holds the text of a visit with no answer. While that toast is open, a second equal failure is not announced again. Never return `false` from a global `router.on('networkError')`: a prefetch that failed would stay pending, and its link would stop working.
- **A failure told where it happened** claims its toast: `useConfirmedRequest` already does. A component of its own calls `claimRequestFailure(error)` (`#core/ui/app/toast`) synchronously in `onNetworkError`. Which refusals answer a status, which redirect, and refused against unknown: [[inertia]], `references/forms.md`.

## Workflow

### Add a new notification type

1. **Scaffold** with `node ace make:inbox-notification OrderShipped`, move it to `app/<mod>/notifications/`, and copy the shape of `user_welcome_notification.ts`. Prefer a translation key with values for the title and the body (`member_invited_notification.ts`): it is translated when read, in the reader's language.
2. **Schedule it** from the action: `NotifyOrderShippedWorkflow.dispatch(...)` when this is the only reaction and lives in the same module; otherwise emit an event, whose listener (`app/<mod>/listeners/notify_order_shipped_listener.ts`, bound in `<mod>/start/events.ts`) only dispatches the workflow ([[actions-events]]).
3. **Workflow**: one `ctx.localStep` per send, which loads the user by id and calls `facteur.notification(...).params(...).to([user]).send()`. Canonical: `app/users/workflows/send_welcome_workflow.ts`. Run `pnpm ace codegen` for discovery.
4. **Client**: nothing to do; the bell and the page render every item. `.toast('info')` when it should pop up as it arrives.
5. **Try it out**: a `static sample(to)` on the class, then `node ace inbox:send order-shipped ana@example.com` sends it to that user on every channel (mail lands in Mailpit in development).
6. **Verify** with a workflow spec (below).

### Custom SSE channel (not an inbox item)

For resource-scoped realtime (job progress, live status) that is not a per-user inbox item: [references/custom-sse-channel.md](references/custom-sse-channel.md).

### Testing

The package's assertions (`adonis-inertia-notifications/testing`) are in `docs/operate/testing.md`.

- **Only the kit's wiring is tested here.** Read, seen, snooze, mute, `key`, `once`, `complete` and the channel authorization are the package's own behaviour, covered by its suite: do not write specs for them.
- **A workflow**: run it on `createTestEngine()` from `@adonis-agora/durable/testing`, with `using mails = mail.fake()` when a step also mails, then assert the inbox row through `user.inbox().where('type', 'UserWelcomeNotification')`. Canonical: `app/users/tests/unit/workflows/send_welcome_workflow.spec.ts`. For a delivery claim, run the listener too: a dispatch stub only proves scheduling.
- **A switched-off channel is proved with a real send**, never `facteur.fake()`, which records before the rules run. Canonical: `app/users/tests/functional/users/member_invited.spec.ts`. Anything that sends `MemberInvitedNotification` needs `using mails = mail.fake()`, or it reaches the SMTP mailer.
- **The wiring**: `app/notifications/tests/functional/notifications/` (routes behind auth, migrations equal to the stubs, the page, the preferences table, the event stream) and `app/notifications/tests/unit/` (the pause, the prune).
- **Toasts of a response**: `assertToast(assert, response, { type, title })`, on the redirect itself (`.redirects(0)`). Canonical: `app/help/tests/functional/help/pages.spec.ts`. A flash: `response.assertFlashMessage('error', text)`.
- **Stories**: `apps/storybook/stories/screens/notifications.stories.tsx` (bell and page, on a fake inbox server), `settings.stories.tsx` (preferences), `content/toasts.stories.tsx`. A story that needs `errorToasts` turns it on with `asInProduction()` (`apps/storybook/src/form_server.ts`) in `beforeEach`, which returns its cleanup: a client of its own would lack the parts the layouts use.

See [[testing]].

## Gotchas

- **`startNotifications()` runs in the browser entry, before `createInertiaApp`**, and never in `ssr.tsx`: started later, the first page's counts are missed.
- **`setTranslations()` never runs on the server**: its table is global, and concurrent requests in two locales would mix. Texts that render there go through the provider's `labels`.
- **Provider and `<Toaster />` at the same position in both entries**, or `useId` shifts and the hydration fails. Check it in a dev build (`config/ssr.ts` lists the server-rendered pages). The settings page and the admin layout read the browser's storage and stay client-rendered.
- **Code that reads `client.inbox` or `client.preferences` outside the package's components** adds `inbox()` or `preferences()` next to `allParts()`, which leaves them out.
- **Sticky day headings that do not stick**: a wrapper with `overflow-x-hidden`. Use `overflow-x-clip`.
- **Unstyled toasts** mean the `@source` in `app/core/ui/css/app.css` does not reach the installed package: it is relative to that file, to the app's own `node_modules`. The Storybook css imports the same file, so it needs no path of its own.
- **One Transmit client**: a feature with channels of its own creates it once and passes it to `transmitAdapter(transmit)`, or each opens its own stream (`docs/delivery/realtime.md`).
- **Existing dev databases need `pnpm ace migration:fresh`** after these migrations change: without `inbox_preferences`, every counts read fails (the shared prop is `null`) and the preferences routes answer 500.

## Anti-patterns

- ❌ Calling `facteur.notification(...).send()` from an action or a listener — schedule a workflow; its step sends.
- ❌ `asInboxMessage()` without `.from(this)` (or `.type()`) — the channel throws and nothing is stored.
- ❌ Naming the app page route `notifications.index` and registering the package routes without `as: 'inbox'` — the names clash.
- ❌ Writing a package option from memory — read the installed page.
- ❌ Sending massive payloads in an item — keep `title`/`body`/`url`; the list is fetched from the API.

## Related skills

[[actions-events]] · [[routes]] · [[mail]] · [[layout-shells]] · [[testing]] · [[authorization]]
