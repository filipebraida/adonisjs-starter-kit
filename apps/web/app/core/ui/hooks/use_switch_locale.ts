import { router, useHttp } from '@inertiajs/react'

import { urlFor } from '~/app/client'
import { useTranslation } from '#core/ui/hooks/use_translation'

/**
 * Switches the interface's language: kept on the account (or a cookie when
 * signed out), then applied by reloading the page. The page is not left, so
 * this works where the browser sends no Referer to come back by.
 */
export function useSwitchLocale() {
  const { changeLanguage } = useTranslation()
  const { post } = useHttp({})

  return async (code: string) => {
    await post(urlFor('locale.switch', { locale: code }))
    router.reload({ onSuccess: () => changeLanguage(code) })
  }
}
