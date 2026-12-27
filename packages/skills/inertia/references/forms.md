# Forms

Inertia forms in this kit use the project wrapper `Form` from `#core/ui/components/form`, never the raw `<Form>` of `@inertiajs/react` or `@adonisjs/inertia/react` (the lint rule `ui-use-project-form` rejects it in a screen).

## Why the wrapper?

`app/core/ui/components/form.tsx` wraps `<Form>` from `@adonisjs/inertia/react` and puts its `errors` into `FormErrorsContext`. `<Field name>` (same module) sets `FieldNameContext`, and each `<FieldError />` reads both and shows its field's error. Without the wrapper you would prop-drill `errors` to every field.

## Happy path — declarative `<Form>`

```tsx
import { usePage } from '@inertiajs/react'

import { Field, FieldError, Form } from '#core/ui/components/form'
import { useTranslation } from '#core/ui/hooks/use_translation'

import { Button } from '@workspace/ui/components/button'
import { FieldLabel } from '@workspace/ui/components/field'
import { Input } from '@workspace/ui/components/input'

export function ExampleForm() {
  const { t } = useTranslation()
  const { error: errorMessage } = usePage().flash

  return (
    <Form route="<mod>.<action>">
      {({ processing }) => (
        <>
          <Field name="email">
            <FieldLabel htmlFor="email">{t('<mod>.form.email.label')}</FieldLabel>
            <Input id="email" name="email" type="email" required />
            <FieldError />
          </Field>

          <Button type="submit" disabled={processing}>
            {t('<mod>.form.submit')}
          </Button>

          {/* Root error (flash, not field-level) */}
          <FieldError errors={errorMessage ? [{ message: errorMessage }] : []} />
        </>
      )}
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

Real forms: `app/auth/ui/components/{login_form,forgot_password_form,reset_password_form,registration_form}.tsx`.

## When `useForm` instead of `<Form>`

Only when the state is not a flat set of named inputs, and then the file opens with the reason (the lint looks for it):

```tsx
// useForm and not <Form>: <reason>
```

Reasons that hold in this kit:

- Upload progress bound to UI state, or a preview of the picked file (`app/users/ui/components/profile_form.tsx`).
- A controlled field component shared by create and edit (`app/users/ui/pages/create.tsx`, `edit.tsx`).
- A Radix `Select` driven by form state (`app/users/ui/pages/invite.tsx`).
- A confirm button that sits outside the `<form>` (`app/users/ui/components/users_delete_dialog.tsx`).
- Wizard steps, chained submissions, transforming data inside a hook.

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

With `<Form>`: add `<input type="file" name="...">` — multipart is enabled automatically.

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

Or with `useForm`: `form.transform((data) => ({ ...data, slug: slugify(data.title) }))`.

## Gotchas

- **`route=`** is type-safe (Tuyau) — if TS complains, the route probably lacks `.as('name')` or the registry is stale (`pnpm ace codegen`).
- `<FieldError />` with no ancestor `<Field name>` and no `errors` prop renders nothing, silently.
- `useForm` **does not** feed the wrapper's error context: use `form.errors.field` directly, not `<FieldError />`.
- Double submit: `disabled={processing}` on the button is enough.

## Official docs

- Forms (v3): https://inertiajs.com/docs/v3/the-basics/forms
- File uploads: https://inertiajs.com/docs/v3/the-basics/file-uploads
- Validation: https://inertiajs.com/docs/v3/the-basics/validation
