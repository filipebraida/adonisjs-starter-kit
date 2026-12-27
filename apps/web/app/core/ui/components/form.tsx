import React from 'react'
import type { VisitOptions } from '@inertiajs/core'
import { usePage } from '@inertiajs/react'
import { Form as InertiaForm } from '@adonisjs/inertia/react'
import { useModal } from 'adonis-inertia-modal/react'

import { claimRequestFailure } from '#core/ui/app/toast'
import {
  type FormErrors,
  FormErrorsContext,
  FormFailureContext,
} from '#core/ui/components/form_context'

export { Field } from '#core/ui/components/field'
export { FieldError } from '#core/ui/components/field_error'

type InertiaChildren = React.ComponentProps<typeof InertiaForm>['children']
type FormSlotProps = InertiaChildren extends
  React.ReactNode | ((props: infer Props) => React.ReactNode)
  ? Props
  : never

type AppFormProps = Record<string, unknown> & {
  children: React.ReactNode | ((props: FormSlotProps) => React.ReactNode)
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
  const { children, options, ...formProps } = props
  const inPageModal = useModal() !== null
  const { url } = usePage()
  const visitOptions = options as VisitOptions | undefined
  // As Inertia does: a callback in `options` replaces the prop of the same name.
  const given = { ...formProps, ...visitOptions } as VisitOptions

  // A second submit would interrupt the first, which the server may already be
  // running, and send another. A ref, because it may come before the next render.
  const sendingRef = React.useRef(false)
  const failureShownRef = React.useRef(false)
  const [failures, setFailures] = React.useState(0)
  const failure = React.useMemo(
    () => ({
      count: failures,
      onShown: () => {
        failureShownRef.current = true
        return () => {
          failureShownRef.current = false
        }
      },
    }),
    [failures]
  )

  // Refused, the form comes back to the page it was sent from, which the server
  // may spell another way (`roles%5B%5D=user`, `roles[]=user`). Any change in
  // `page.url` closes the page-modal, with what was typed, and adds a history
  // entry. Inertia's `preserveUrl` cannot depend on the answer: it would also
  // hold the address of an accepted form. This callback has the page before it
  // is applied, for this visit alone.
  const keepSpelling = (page: Parameters<NonNullable<VisitOptions['onBeforeUpdate']>>[0]) => {
    const refused = Object.keys(page.props.errors ?? {}).length > 0
    if (refused && isSameAddress(page.url, url)) page.url = url
  }

  const submitOptions: VisitOptions = {
    ...visitOptions,
    onBefore: (visit) => (sendingRef.current ? false : given.onBefore?.(visit)),
    onStart: (visit) => {
      sendingRef.current = true
      return given.onStart?.(visit)
    },
    onBeforeUpdate: (page) => {
      setFailures(0)
      if (inPageModal) keepSpelling(page)
      // The form's own callback last: it sees the page as it will be applied.
      return given.onBeforeUpdate?.(page)
    },
    onNetworkError: (error) => {
      setFailures((count) => count + 1)
      // Told in the form, this failure is not told by a toast too. Only here is
      // it in time: later, in an effect, the toast may already be open.
      const shown = failureShownRef.current
      if (shown) claimRequestFailure(error)
      const result = given.onNetworkError?.(error)
      // And it is handled; otherwise Inertia goes on reporting it.
      return shown ? false : result
    },
    // Also after a failure, a cancel or an interruption.
    onFinish: (visit) => {
      sendingRef.current = false
      return given.onFinish?.(visit)
    },
  }

  return (
    <InertiaForm {...(formProps as any)} options={submitOptions}>
      {(slotProps) => (
        <FormErrorsContext value={slotProps.errors as FormErrors | undefined}>
          <FormFailureContext value={failure}>
            {typeof children === 'function' ? children(slotProps) : children}
          </FormFailureContext>
        </FormErrorsContext>
      )}
    </InertiaForm>
  )
}
