import React from 'react'
import type { VisitOptions } from '@inertiajs/core'
import { usePage } from '@inertiajs/react'
import { Form as InertiaForm } from '@adonisjs/inertia/react'
import { useModal } from 'adonis-inertia-modal/react'

import { type FormErrors, FormErrorsContext } from '#core/ui/components/form_context'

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

  // Refused, the form comes back to the page it was sent from, which the server
  // may spell another way (`roles%5B%5D=user`, `roles[]=user`). Any change in
  // `page.url` closes the page-modal, with what was typed, and adds a history
  // entry. Inertia's `preserveUrl` cannot depend on the answer: it would also
  // hold the address of an accepted form. This callback has the page before it
  // is applied, for this visit alone.
  const keepSpelling: VisitOptions['onBeforeUpdate'] = (page) => {
    const refused = Object.keys(page.props.errors ?? {}).length > 0
    if (refused && isSameAddress(page.url, url)) page.url = url
    // The form's own callback last: it sees the page as it will be applied.
    return visitOptions?.onBeforeUpdate?.(page)
  }

  return (
    <InertiaForm
      {...(formProps as any)}
      options={inPageModal ? { ...visitOptions, onBeforeUpdate: keepSpelling } : visitOptions}
    >
      {(slotProps) => (
        <FormErrorsContext value={slotProps.errors as FormErrors | undefined}>
          {typeof children === 'function' ? children(slotProps) : children}
        </FormErrorsContext>
      )}
    </InertiaForm>
  )
}
