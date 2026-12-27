import { use, useEffect } from 'react'
import { WifiOff } from 'lucide-react'

import { Alert, AlertDescription, AlertTitle } from '@workspace/ui/components/alert'

import { FormFailureContext } from '#core/ui/components/form_context'
import { useTranslation } from '#core/ui/hooks/use_translation'

/**
 * Tells, inside a `<Form>` and under its actions, that the connection failed
 * before an answer. Whether the server got the request is not known, so it does
 * not say that nothing was saved, and nothing is sent again by itself. What to
 * do now is the screen's to say, as `children`: it knows what sending again
 * would repeat, such as an e-mail.
 */
export function FormFailure({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation()
  const failure = use(FormFailureContext)
  const onShown = failure?.onShown
  const count = failure?.count ?? 0

  useEffect(() => onShown?.(), [onShown])

  if (count === 0) return null

  return (
    // Keyed by the failure: the next one is a new alert, read out again.
    <Alert key={count} variant="destructive">
      <WifiOff aria-hidden />
      <AlertTitle>{t('core.form.no_answer.title')}</AlertTitle>
      <AlertDescription>
        {t('core.form.no_answer.description')} {children}
      </AlertDescription>
    </Alert>
  )
}
