import { router, usePage } from '@inertiajs/react'

/**
 * What the last answer said of a form before sign-in, shown inline. It lives in
 * the page, not in the form: `untilJudged` takes it away when the next try gets
 * no page back, or it would read as that try's result.
 */
export function useFormFlash() {
  const { error, success } = usePage().flash
  // The same page, without its flash.
  const forget = () => router.replace({ preserveState: true, preserveScroll: true })

  return { error, success, untilJudged: { onNetworkError: forget, onHttpException: forget } }
}
