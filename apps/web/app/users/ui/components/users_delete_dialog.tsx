// useForm and not <Form>: nothing is typed into a form here. The confirm button sits in
// the footer of ConfirmDialog and shows the request in flight through `processing`.
import { useForm } from '@inertiajs/react'
import { useMemo, useState } from 'react'
import { Trans } from 'react-i18next'
import { AlertTriangleIcon } from 'lucide-react'

import { Alert, AlertDescription, AlertTitle } from '@workspace/ui/components/alert'
import { Input } from '@workspace/ui/components/input'
import { toast } from '#core/ui/app/toast'

import { ConfirmDialog } from '#core/ui/components/confirm_dialog'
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

export function UsersDeleteDialog({ open, onOpenChange, currentRow, returnFocus }: Props) {
  const [value, setValue] = useState('')
  const { delete: destroy, processing } = useForm()
  const { t } = useTranslation()

  const roleName = roleLabel(t, displayRole(currentRow.roles) ?? ROLES.USER)

  const handleDelete = () => {
    if (value.trim() !== currentRow.email) return

    destroy(urlFor('users.destroy', { id: currentRow.id }), {
      preserveScroll: true,
      onSuccess: () => {
        onOpenChange(false)
        toast.success(t('users.delete.toast.title'), { description: currentRow.email })
      },
    })
  }

  const title = useMemo(
    () => (
      <span className="text-destructive flex items-center gap-2">
        <AlertTriangleIcon className="mr-1 inline-block stroke-destructive" size={18} />
        <span>{t('users.delete.title')}</span>
      </span>
    ),
    [t]
  )

  const desc = useMemo(
    () => (
      <div className="space-y-4">
        <p className="mb-2">
          <Trans
            i18nKey="users.delete.description"
            values={{ email: currentRow.email, role: roleName }}
            components={{
              strong1: <span className="font-bold" />,
              strong2: <span className="font-bold" />,
            }}
          />
        </p>

        <Input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={t('users.delete.confirm_placeholder')}
        />

        <Alert variant="destructive">
          <AlertTitle>{t('users.delete.alert.title')}</AlertTitle>
          <AlertDescription>{t('users.delete.alert.description')}</AlertDescription>
        </Alert>
      </div>
    ),
    [t, currentRow.email, roleName, value]
  )

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      returnFocus={returnFocus}
      handleConfirm={handleDelete}
      disabled={value.trim() !== currentRow.email || processing}
      isLoading={processing}
      title={title}
      desc={desc}
      confirmText={t('users.delete.confirm_button')}
      destructive
    />
  )
}
