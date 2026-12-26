import { useEffect } from 'react'

/**
 * The browser side of `CredentialLinkMiddleware`. The header rules the document,
 * and an Inertia visit keeps the document: leaving this page has to give the
 * Referer back, or `redirect().back()` would land on `/` until the next reload.
 */
export function useNoReferrer() {
  useEffect(() => {
    const meta =
      document.head.querySelector<HTMLMetaElement>('meta[name="referrer"]') ??
      document.head.appendChild(document.createElement('meta'))
    meta.name = 'referrer'
    meta.content = 'no-referrer'

    return () => {
      // The browsers' own default.
      meta.content = 'strict-origin-when-cross-origin'
    }
  }, [])
}
