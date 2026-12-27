import { useMemo, useState } from 'react'
import { Trans } from 'react-i18next'

import { ConfirmDialog } from '#core/ui/components/confirm_dialog'
import { Alert, AlertDescription, AlertTitle } from '@workspace/ui/components/alert'
import { Input } from '@workspace/ui/components/input'
import { toast } from '#core/ui/app/toast'
import { AlertTriangleIcon } from 'lucide-react'

import { useConfirmedRequest } from '#core/ui/hooks/use_confirmed_request'
import { useTranslation } from '#core/ui/hooks/use_translation'
import { urlFor } from '~/app/client'

import type { Data } from '@generated/data'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentRow: Data.Users.Token
}

export function TokensDeleteDialog({ open, onOpenChange, currentRow }: Props) {
  const [value, setValue] = useState('')
  const { t } = useTranslation()
  const { send, processing, noAnswer } = useConfirmedRequest(
    'delete',
    urlFor('tokens.destroy', { id: currentRow.id }),
    {
      onClose: () => onOpenChange(false),
      onSuccess: () =>
        toast.success(t('users.delete_token.toast.title'), { description: currentRow.name }),
    }
  )

  const handleDelete = () => {
    if (value.trim() !== currentRow.name) return

    send()
  }

  const title = useMemo(
    () => (
      <span className="text-destructive flex items-center gap-2">
        <AlertTriangleIcon className="mr-1 inline-block stroke-destructive" size={18} />
        <span>{t('users.delete_token.title')}</span>
      </span>
    ),
    [t]
  )

  const desc = useMemo(
    () => (
      <div className="space-y-4">
        <p className="mb-2">
          <Trans
            i18nKey="users.delete_token.description"
            values={{ token_name: currentRow.name }}
            components={{
              strong1: <span className="font-bold" />,
              strong2: <span className="font-bold" />,
            }}
          />
        </p>

        <Input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={t('users.delete_token.confirm_placeholder')}
        />

        <Alert variant="destructive">
          <AlertTitle>{t('users.delete.alert.title')}</AlertTitle>
          <AlertDescription>{t('users.delete.alert.description')}</AlertDescription>
        </Alert>
      </div>
    ),
    [t, currentRow.name, value]
  )

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      handleConfirm={handleDelete}
      disabled={value.trim() !== currentRow.name}
      isLoading={processing}
      noAnswer={noAnswer && t('users.delete_token.no_answer')}
      title={title}
      desc={desc}
      confirmText={t('users.delete.confirm_button')}
      destructive
    />
  )
}
