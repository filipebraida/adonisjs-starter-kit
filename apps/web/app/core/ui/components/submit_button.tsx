import { useEffect, useState } from 'react'
import { useFormContext } from '@inertiajs/react'

import { Button } from '@workspace/ui/components/button'

import { useFormFailure } from '#core/ui/components/form_context'
import { useTranslation } from '#core/ui/hooks/use_translation'

/** Under this, an indicator would only blink. */
const SLOW_MS = 250

type SubmitButtonProps = Omit<
  React.ComponentProps<typeof Button>,
  'type' | 'asChild' | 'pending' | 'aria-disabled'
>

/**
 * The submit of a `<Form>`: it knows when the form is sending and tells it once
 * that takes a while. It is never `disabled` for that, which would drop the
 * keyboard's focus: the form itself refuses a second submit.
 */
export function SubmitButton(props: SubmitButtonProps) {
  const { t } = useTranslation()
  useFormFailure('SubmitButton')
  const { processing } = useFormContext()!
  const [slow, setSlow] = useState(false)

  useEffect(() => {
    if (!processing) return
    const timer = setTimeout(() => setSlow(true), SLOW_MS)
    return () => {
      clearTimeout(timer)
      setSlow(false)
    }
  }, [processing])

  return (
    <>
      <Button {...props} type="submit" aria-disabled={processing || undefined} pending={slow} />
      <span role="status" className="sr-only">
        {slow && t('core.form.sending')}
      </span>
    </>
  )
}
