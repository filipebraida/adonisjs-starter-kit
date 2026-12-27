import { useEffect, useState } from 'react'

import { Button } from '@workspace/ui/components/button'

import { useTranslation } from '#core/ui/hooks/use_translation'

/** Under this, an indicator would only blink. */
const SLOW_MS = 250

type PendingButtonProps = Omit<
  React.ComponentProps<typeof Button>,
  'asChild' | 'pending' | 'aria-disabled'
> & { processing: boolean }

/**
 * A button that tells, once it takes a while, that what it started is running.
 * It is never `disabled` for that, which would drop the keyboard's focus:
 * whoever sends refuses the second press (`<Form>`, `useConfirmedRequest`).
 */
export function PendingButton({ processing, ...props }: PendingButtonProps) {
  const { t } = useTranslation()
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
      <Button {...props} aria-disabled={processing || undefined} pending={slow} />
      <span role="status" className="sr-only">
        {slow && t('core.form.sending')}
      </span>
    </>
  )
}
