import { useMemo } from 'react'
import { Trans } from 'react-i18next'
import { UserIcon } from 'lucide-react'

import { Alert, AlertDescription, AlertTitle } from '@workspace/ui/components/alert'
import { toast } from '#core/ui/app/toast'

import { ConfirmDialog } from '#core/ui/components/confirm_dialog'
import { useConfirmedRequest } from '#core/ui/hooks/use_confirmed_request'
import { useTranslation } from '#core/ui/hooks/use_translation'
import { urlFor } from '~/app/client'

import { displayRole, ROLES } from '#auth/enums/role'
import { roleLabel } from '#users/ui/components/users_types'

import type { Data } from '@generated/data'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentRow: Data.Users.User.Variants['forList']
  returnFocus: React.RefObject<HTMLElement | null>
}

export function UsersImpersonateDialog({ open, onOpenChange, currentRow, returnFocus }: Props) {
  const { t } = useTranslation()
  const { send, processing, noAnswer } = useConfirmedRequest(
    'post',
    urlFor('users.impersonate.handle', { id: currentRow.id }),
    {
      onClose: () => onOpenChange(false),
      onSuccess: () =>
        toast.success(t('users.impersonate.toast.title'), { description: currentRow.email }),
    }
  )

  const roleName = roleLabel(t, displayRole(currentRow.roles) ?? ROLES.USER)

  const title = useMemo(
    () => (
      <span className="flex items-center gap-2">
        <UserIcon className="mr-1 inline-block" size={18} />
        <span>{t('users.impersonate.title')}</span>
      </span>
    ),
    [t]
  )

  const desc = useMemo(
    () => (
      <div className="space-y-4">
        <p className="mb-2">
          <Trans
            i18nKey="users.impersonate.description"
            values={{ email: currentRow.email, role: roleName }}
            components={{
              strong1: <span className="font-bold" />,
              strong2: <span className="font-bold" />,
            }}
          />
        </p>

        <Alert>
          <AlertTitle>{t('users.impersonate.alert.title')}</AlertTitle>
          <AlertDescription>{t('users.impersonate.alert.description')}</AlertDescription>
        </Alert>
      </div>
    ),
    [t, currentRow.email, roleName]
  )

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      returnFocus={returnFocus}
      handleConfirm={send}
      isLoading={processing}
      noAnswer={noAnswer && t('users.impersonate.no_answer')}
      title={title}
      desc={desc}
      confirmText={t('users.impersonate.confirm_button')}
    />
  )
}
