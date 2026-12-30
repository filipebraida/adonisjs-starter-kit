import { use } from 'react'
import { useFormContext } from '@inertiajs/react'

import { OutcomeUnknownContext } from '#core/ui/components/form_context'
import { PendingButton } from '#core/ui/components/pending_button'

type SubmitButtonProps = Omit<React.ComponentProps<typeof PendingButton>, 'type' | 'processing'>

/** The submit of a `<Form>`: it knows when the form is sending, and the form itself refuses a second submit. */
export function SubmitButton(props: SubmitButtonProps) {
  if (use(OutcomeUnknownContext) === undefined) {
    throw new Error('<SubmitButton> works only inside <Form> from #core/ui/components/form')
  }
  const { processing } = useFormContext()!

  return <PendingButton {...props} type="submit" processing={processing} />
}
