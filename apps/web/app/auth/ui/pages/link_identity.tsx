import { Head } from '@inertiajs/react'

import type { InertiaProps } from '#core/ui/app/types'
import { useTranslation } from '#core/ui/hooks/use_translation'

import type { SocialProvider } from '#auth/enums/social_provider'
import { LinkIdentityForm } from '#auth/ui/components/link_identity_form'
import AuthLayout from '#auth/ui/layouts/auth'

type PageProps = InertiaProps<{
  provider: SocialProvider
  email: string
  /** What proves the account is theirs: its password, or the mailed link when it has none. */
  proof: 'password' | 'mail'
  mailConfirmed: boolean
}>

export default function LinkIdentityPage({ provider, email, proof, mailConfirmed }: PageProps) {
  const { t } = useTranslation()

  return (
    <AuthLayout>
      <Head title={t('auth.link_identity.title')} />
      <LinkIdentityForm
        provider={t(`auth.social.providers.${provider}`)}
        email={email}
        ask={proof === 'password' ? 'password' : mailConfirmed ? 'nothing' : 'mail'}
      />
    </AuthLayout>
  )
}
