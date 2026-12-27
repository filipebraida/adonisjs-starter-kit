import React from 'react'
import type { PendingVisit, VisitOptions } from '@inertiajs/core'
import { usePage } from '@inertiajs/react'
import { Form as InertiaForm } from '@adonisjs/inertia/react'
import { useModal } from 'adonis-inertia-modal/react'

import { claimRequestFailure } from '#core/ui/app/toast'
import {
  type AskToLeave,
  type FormErrors,
  FormErrorsContext,
  FormFailureContext,
} from '#core/ui/components/form_context'
import { LeaveGuard } from '#core/ui/components/leave_guard'

export { Field } from '#core/ui/components/field'
export { FieldError } from '#core/ui/components/field_error'

type InertiaChildren = React.ComponentProps<typeof InertiaForm>['children']
type FormSlotProps = InertiaChildren extends
  React.ReactNode | ((props: infer Props) => React.ReactNode)
  ? Props
  : never

type AppFormProps = Record<string, unknown> & {
  /** `leave` closes a form that is not a page of its own: with `guard`, it asks first when something was changed. */
  children: React.ReactNode | ((props: FormSlotProps & { leave: AskToLeave }) => React.ReactNode)
  /** Asks before an exit throws away what was changed: the page-modal, another page, Back, a reload, `leave`. */
  guard?: boolean
}

const parse = (address: string) => new URL(address, 'http://internal')

/** Whether two spellings (`roles%5B%5D=user`, `roles[]=user`) name the same address. */
function isSameAddress(one: string, other: string): boolean {
  const [a, b] = [parse(one), parse(other)]
  return (
    a.pathname === b.pathname &&
    JSON.stringify([...a.searchParams]) === JSON.stringify([...b.searchParams])
  )
}

export function Form(props: AppFormProps) {
  const { children, options, guard = false, ...formProps } = props
  const inPageModal = useModal() !== null
  const { url } = usePage()
  const visitOptions = options as VisitOptions | undefined
  // As Inertia does: a callback in `options` replaces the prop of the same name.
  const given = { ...formProps, ...visitOptions } as VisitOptions

  // A second submit would interrupt the first, which the server may already be
  // running, and send another. A ref, because it may come before the next render.
  const sendingRef = React.useRef(false)
  // For the guard: the form's own submit is not an exit, and once accepted there is nothing to lose.
  const ownVisitRef = React.useRef<PendingVisit | null>(null)
  const releasedRef = React.useRef(false)
  const askRef = React.useRef<AskToLeave | null>(null)
  const leave = React.useCallback<AskToLeave>(
    (go) => (askRef.current ? askRef.current(go) : go()),
    []
  )
  // The errors on screen are of the last try the server judged: one it did not judge has none.
  const formRef = React.useRef<Pick<FormSlotProps, 'clearErrors'> | null>(null)
  const failureShownRef = React.useRef(false)
  const [failures, setFailures] = React.useState(0)
  const [outcomeUnknown, setOutcomeUnknown] = React.useState(false)
  const failure = React.useMemo(
    () => ({
      count: failures,
      outcomeUnknown,
      onShown: () => {
        failureShownRef.current = true
        return () => {
          failureShownRef.current = false
        }
      },
    }),
    [failures, outcomeUnknown]
  )

  // Refused, the form comes back to the page it was sent from, which the server
  // may spell another way (`roles%5B%5D=user`, `roles[]=user`). Any change in
  // `page.url` closes the page-modal, with what was typed, and adds a history
  // entry. Inertia's `preserveUrl` cannot depend on the answer: it would also
  // hold the address of an accepted form. This callback has the page before it
  // is applied, for this visit alone.
  const keepSpelling = (page: Parameters<NonNullable<VisitOptions['onBeforeUpdate']>>[0]) => {
    if (isSameAddress(page.url, url)) page.url = url
  }

  const submitOptions: VisitOptions = {
    ...visitOptions,
    onBefore: (visit) => {
      if (sendingRef.current) return false
      ownVisitRef.current = visit
      return given.onBefore?.(visit)
    },
    onStart: (visit) => {
      sendingRef.current = true
      return given.onStart?.(visit)
    },
    onBeforeUpdate: (page) => {
      setFailures(0)
      const refused = Object.keys(page.props.errors ?? {}).length > 0
      if (!refused) {
        releasedRef.current = true
        setOutcomeUnknown(false)
      } else if (inPageModal) keepSpelling(page)
      // The form's own callback last: it sees the page as it will be applied.
      return given.onBeforeUpdate?.(page)
    },
    onNetworkError: (error) => {
      setFailures((count) => count + 1)
      setOutcomeUnknown(true)
      formRef.current?.clearErrors()
      // Told in the form, this failure is not told by a toast too. Only here is
      // it in time: later, in an effect, the toast may already be open.
      const shown = failureShownRef.current
      if (shown) claimRequestFailure(error)
      const result = given.onNetworkError?.(error)
      // And it is handled; otherwise Inertia goes on reporting it.
      return shown ? false : result
    },
    // Answered with a status and no page: refused, or an error that may come after the commit.
    onHttpException: (response) => {
      setFailures(0)
      if (response.status >= 500) setOutcomeUnknown(true)
      formRef.current?.clearErrors()
      return given.onHttpException?.(response)
    },
    // Also after a failure, a cancel or an interruption.
    onFinish: (visit) => {
      sendingRef.current = false
      return given.onFinish?.(visit)
    },
  }

  return (
    <InertiaForm
      // Saved and still on screen, what was sent is what the next change is compared with.
      setDefaultsOnSuccess={guard}
      {...(formProps as any)}
      ref={formRef}
      options={submitOptions}
    >
      {(slotProps) => (
        <FormErrorsContext value={slotProps.errors as FormErrors | undefined}>
          <FormFailureContext value={failure}>
            {typeof children === 'function' ? children({ ...slotProps, leave }) : children}
            {guard && (
              <LeaveGuard ownVisitRef={ownVisitRef} releasedRef={releasedRef} askRef={askRef} />
            )}
          </FormFailureContext>
        </FormErrorsContext>
      )}
    </InertiaForm>
  )
}
