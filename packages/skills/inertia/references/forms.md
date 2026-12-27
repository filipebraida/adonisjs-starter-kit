# Forms

Inertia forms in this kit use the project wrapper `Form` from `#core/ui/components/form`, never the raw `<Form>` of `@inertiajs/react` or `@adonisjs/inertia/react` (the lint rule `ui-use-project-form` rejects it in a screen).

## Why the wrapper?

`app/core/ui/components/form.tsx` wraps `<Form>` from `@adonisjs/inertia/react` and puts its `errors` into `FormErrorsContext`. `<Field name>` (same module) sets `FieldNameContext`, and each `<FieldError />` reads both and shows its field's error. Without the wrapper you would prop-drill `errors` to every field.

## Happy path — declarative `<Form>`

```tsx
import { usePage } from '@inertiajs/react'

import { Field, FieldError, Form } from '#core/ui/components/form'
import { SubmitButton } from '#core/ui/components/submit_button'
import { useTranslation } from '#core/ui/hooks/use_translation'

import { FieldLabel } from '@workspace/ui/components/field'
import { Input } from '@workspace/ui/components/input'

export function ExampleForm() {
  const { t } = useTranslation()
  const { error: errorMessage } = usePage().flash

  return (
    <Form route="<mod>.<action>">
      <Field name="email">
        <FieldLabel htmlFor="email">{t('<mod>.form.email.label')}</FieldLabel>
        <Input id="email" name="email" type="email" required />
        <FieldError />
      </Field>

      <SubmitButton>{t('<mod>.form.submit')}</SubmitButton>

      {/* Root error (flash, not field-level) */}
      <FieldError errors={errorMessage ? [{ message: errorMessage }] : []} />
    </Form>
  )
}
```

Key points:

- **`route="..."`** (not `action="..."`) — the HTTP method comes from the Adonis route. For params, `routeParams={{ id }}`.
- **`<Field name="...">`** sets the name in the context; **`<FieldError />`** with no props reads it.
- **`<FieldError errors={...} />`** with explicit errors — for errors outside a field (flash, rate limit).
- **CSRF is automatic** (`enableXsrfCookie` in `config/shield.ts`).
- **Validation runs in the controller**, after the policy (`request.validateUsing(validator)`); 422 errors arrive in the `errors` shared prop.

Real forms: `app/users/ui/pages/create.tsx` (a page-modal, the whole composition), `app/users/ui/components/profile_form.tsx` (in place, with a file).

## Which protection

`<Form>` alone already refuses a second submit while it sends. The rest is chosen per form, by what is lost when it goes wrong:

| Piece            | Use it when                                                            | Leave it out when                                                            |
| ---------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `<SubmitButton>` | Always, for the submit of a `<Form>`                                   | A search, a filter, a control that applies at once: there is no submit       |
| `<FormFailure>`  | The person stays on the form and has to decide whether to send again   | Nothing was typed or kept: the general toast is enough                       |
| `<Form guard>`   | Redoing it costs: several fields, long text, choices that took thought | One short field, a password typed to confirm: a question there is only noise |

- **`FormFailure`'s text is yours, and it is a fact about the action**: read what a second run does before writing it. Refused by a unique field (`users.action.create.no_answer`), harmless (`users.profile.no_answer`), a second record (`users.tokens.dialogs.add.no_answer`), or a change that ends the session and refuses the old password (`users.password.no_answer`). It goes under the actions, with `className="mt-4"` where the container has no gap; above the footer in a `Dialog`, whose footer is the bottom edge.
- **`guard` covers** the page-modal's exits, other pages, Back and a reload. Do not put `history` on the `ModalLink` of a guarded form: Back has then already happened when the guard is asked, and what was typed may be gone. A form closed in place asks through `leave`, from the render prop: `onClick={() => leave(onClose)}` (`EditCapabilities` in `app/auth/ui/pages/roles/index.tsx`). It does not cover a `Dialog` of `@workspace/ui`: do not write listeners in the page for it.
- **Credentials** are cleared by a refusal (`resetOnError`, `password_form.tsx`) and by closing the form. A try the server did not judge (no answer, or a status with no page: 403, 419, 5xx) keeps them in their fields, masked, and nowhere else: the new password may already be the one that works, and an expired page only needs sending again.
- **Errors are of the last try the server judged**: `<Form>` clears the fields' own when the next one is not judged. A form before sign-in, whose root error is a flash, spreads `untilJudged` (`useFormFlash`, `#auth/ui/hooks/use_form_flash`).
- **Never `disabled` while it sends**, on the button or the fields: it drops the keyboard's focus and what is being typed.

## A confirmation

A `ConfirmDialog` is not a `<Form>`: `useConfirmedRequest` (`#core/ui/hooks/use_confirmed_request`) sends what it confirms, once. The dialog can be closed meanwhile, because no request has a timeout: that does not cancel it, and the result comes in a toast. Copy `app/users/ui/components/users_delete_dialog.tsx`:

```tsx
const { send, processing, noAnswer } = useConfirmedRequest(
  'delete',
  urlFor('users.destroy', { id }),
  { onClose, onSuccess: () => toast.success(t('users.delete.toast.title')) }
)

<ConfirmDialog
  destructive
  isLoading={processing}
  noAnswer={noAnswer && t('users.delete.no_answer')}
  handleConfirm={send}
/>
```

`noAnswer` follows the rule of `FormFailure`'s text: a fact about the action, and what to check first. Render the dialog only while it is open, so what was typed to confirm, and what the last try told, do not come back with it. Closing goes in `onClose`, not in `onSuccess`: by then the open dialog may be another record's.

## When `useForm` instead of `<Form>`

Only when the state is not a flat set of named inputs, and then the file opens with the reason (the lint looks for it):

```tsx
// useForm and not <Form>: <reason>
```

Reasons that hold in this kit:

- Nothing is typed: a button on its own (`PasswordSection` in `app/users/ui/components/account_sections.tsx`).
- Wizard steps, chained submissions.

These do **not** need it, `<Form>` and a `useState` do: upload progress (`progress` in the render prop) and a preview (`profile_form.tsx`), a field unlocked by another and fields shared by two screens (`user_form_fields.tsx`), a Radix `Select` (`name` and `defaultValue`: `invite.tsx`).

It has a cost: `SubmitButton`, `FormFailure` and `guard` work only inside the project `<Form>`. A second submit then cancels the first, which may already be saving, and sends another: only `disabled={form.processing}` stops it, and that drops the keyboard's focus.

```tsx
// useForm and not <Form>: <reason>
import { useForm } from '@inertiajs/react'

import { urlFor } from '~/app/client'

export function ExampleUseForm({ initial }: { initial: { name: string } }) {
  const form = useForm({ name: initial.name })

  function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    form.put(urlFor('<mod>.<action>'), {
      preserveScroll: true,
      onSuccess: () => form.reset(),
    })
  }

  return (
    <form onSubmit={onSubmit}>
      <input value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} />
      {form.errors.name && <span>{form.errors.name}</span>}
      <button disabled={form.processing}>{/* t('...') */}</button>
    </form>
  )
}
```

Useful `form` properties/methods:

| Prop / method        | Purpose                                          |
| -------------------- | ------------------------------------------------ |
| `data`, `setData`    | Controlled field state                           |
| `errors`             | 422 errors (clear when the field changes)        |
| `processing`         | `true` while the submit is in flight             |
| `progress`           | `{ percentage }` during uploads                  |
| `wasSuccessful`      | Last submit succeeded                            |
| `recentlySuccessful` | Succeeded within the last 2s (useful for toasts) |
| `reset()`            | Restore initial state                            |
| `clearErrors()`      | Clear `errors`                                   |
| `cancel()`           | Abort a submit in flight                         |
| `transform(fn)`      | Transform the payload before sending             |

## File uploads

With `<Form>`: add `<input type="file" name="...">` — multipart is enabled automatically, and the render prop has `progress` (`profile_form.tsx`).

With `useForm`: put a `File` in the data; `forceFormData: true` when nothing else forces multipart. Progress:

```tsx
{
  form.progress && <Progress value={form.progress.percentage} />
}
```

In the controller, fields declared as `vine.file({ extnames, size })` arrive as `MultipartFile` — see the `attachment` skill.

## Errors — field vs root

- **Field errors** (VineJS 422): land in `errors[fieldName]`. The wrapper's `<FieldError />` resolves them.
- **How a mutation is refused.** Inertia runs `onSuccess` whenever a page answers without `errors`, whatever its status or toasts say: a toast alone tells the person, not the form.
  - **Nowhere to go**: a status and no page. The form stays with what was typed and the notifications client shows the toast. Throwing is enough: `#core/exceptions/handler` does it for no permission (403), an expired page (419), a record that is gone (404) and an internal error, the limiter for 429.
  - **A redirect** (a rule of the business with its own message, another page to go to): `session.flashInputErrors({ E_CODE: 'E_CODE' })` before it, in the exception, controller or middleware that redirects: `last_admin_exception.ts`, `forgot_password_controller.ts`. Back to a list, `redirect().withQs().back()`: without its search, the page-modal closes.
  - **Validation** needs neither: `request.validateUsing` already goes back with the fields' errors.
- **Unknown is not refused.** A 5xx or no answer may come after the commit. Never say that nothing was saved, never send again by yourself: say to check first. `<Form>` keeps the doubt until a try is accepted, and `guard` asks accordingly.
- **No answer, told in the form**: `<FormFailure>` under the actions. A component of its own that tells it calls `claimRequestFailure(error)` (`#core/ui/app/toast`) synchronously in `onNetworkError`, or the general toast tells it too.
- **Root errors of a pre-login form** (sign in, sign up, password reset): `session.flash('error', i18n.t('...'))` in the controller, read with `usePage().flash.error` and shown inline. On signed-in pages the same flash is toasted by the shells' `useFlashToasts()`; a message that needs a translation key, a description or an action is a server toast: `ctx.toast.error('errors.KEY').values({ ... })` (see [[notifications]]).

## Dynamic fields (array / nested)

Standard HTML naming works:

```tsx
<input name="tags[]" />
<input name="items[0][title]" />
<textarea name="meta[description]" />
```

They arrive as nested arrays/objects in the request body. Validate with `vine.array(...)` / `vine.object(...)`.

## `transform` prop

Modifies the data before sending:

```tsx
<Form route="<mod>.<action>" transform={(data) => ({ ...data, slug: slugify(data.title) })}>
  {/* ... */}
</Form>
```

A list of checkboxes needs it: with none ticked the browser sends no key, which is not an empty list. `transform={(data) => ({ capabilities: data.capabilities ?? [] })}`, with `name="capabilities[]"` on each (`EditCapabilities`). A stored value the app no longer offers still gets its own box, ticked and set apart, or saving would drop it with nobody told.

Or with `useForm`: `form.transform((data) => ({ ...data, slug: slugify(data.title) }))`.

## Gotchas

- **`route=`** is type-safe (Tuyau) — if TS complains, the route probably lacks `.as('name')` or the registry is stale (`pnpm ace codegen`).
- `<FieldError />` with no ancestor `<Field name>` and no `errors` prop renders nothing, silently.
- `useForm` **does not** feed the wrapper's error context: use `form.errors.field` directly, not `<FieldError />`.
- `SubmitButton` and `FormFailure` throw outside the project `<Form>`, by name: change the form around them, do not work around the error.
- An empty file input sends no key at all: validate it with `.nullable().optional()` (`updateProfileValidator`).

## Official docs

- Forms (v3): https://inertiajs.com/docs/v3/the-basics/forms
- File uploads: https://inertiajs.com/docs/v3/the-basics/file-uploads
- Validation: https://inertiajs.com/docs/v3/the-basics/validation
