import { Head } from '@inertiajs/react'

import { useTranslation } from '#core/ui/hooks/use_translation'
import type { InertiaProps } from '#core/ui/app/types'

import AuthLayout from '#auth/ui/layouts/auth'
import { useNoReferrer } from '#auth/ui/hooks/use_no_referrer'
import { ResetPasswordForm } from '#auth/ui/components/reset_password_form'

type PageProps = InertiaProps<{ token: string; hasLinkedAccounts: boolean }>

export default function ResetPasswordPage(props: PageProps) {
  const { t } = useTranslation()
  useNoReferrer()

  return (
    <AuthLayout>
      <Head title={t('auth.reset_password.title')} />
      <ResetPasswordForm token={props.token} hasLinkedAccounts={props.hasLinkedAccounts} />
    </AuthLayout>
  )
}
