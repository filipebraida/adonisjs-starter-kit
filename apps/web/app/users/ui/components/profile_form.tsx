import React, { useEffect, useRef, useState } from 'react'

import { Field, FieldError, Form } from '#core/ui/components/form'
import { FormFailure } from '#core/ui/components/form_failure'
import { SubmitButton } from '#core/ui/components/submit_button'
import { UserAvatar } from '#core/ui/components/user_avatar'
import { useTranslation } from '#core/ui/hooks/use_translation'

import { Button } from '@workspace/ui/components/button'
import { FieldDescription, FieldGroup, FieldLabel, FieldSet } from '@workspace/ui/components/field'
import { Input } from '@workspace/ui/components/input'
import { Progress } from '@workspace/ui/components/progress'
import { toast } from '#core/ui/app/toast'

import type { Data } from '@generated/data'

interface Props {
  user: Data.Users.User.Variants['forProfile']
  /** Closes the form back to reading: after a save, and on Cancel. */
  onClose?: () => void
}

export function ProfileForm({ user, onClose }: Props) {
  const { t } = useTranslation()
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)

  // Runs once the preview is replaced or the form is gone, never while it is on screen.
  useEffect(() => {
    if (previewUrl) return () => URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  const avatarInputRef = useRef<HTMLInputElement>(null)

  function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    setPreviewUrl(file ? URL.createObjectURL(file) : null)
  }

  return (
    <Form
      route="profile.update"
      options={{ preserveScroll: true }}
      className="space-y-4"
      onSuccess={() => {
        setPreviewUrl(null)
        onClose?.()

        toast.success(t('users.action.toast.type_success'), {
          description: t('users.action.toast.settings_updated', {
            setting: t('users.layout.profile'),
          }),
        })
      }}
    >
      {({ errors, progress }) => (
        <FieldSet>
          <FieldGroup>
            <Field name="avatar">
              <div className="flex items-center gap-4">
                <UserAvatar
                  user={{ ...user, avatarUrl: previewUrl ?? user.avatarUrl }}
                  className="size-16"
                />

                <div className="grid gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => avatarInputRef.current?.click()}
                  >
                    {t('users.action.actions.change_avatar')}
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    {t('users.action.actions.avatar_hint')}
                  </span>
                </div>
              </div>

              <Input
                ref={avatarInputRef}
                id="avatar"
                name="avatar"
                type="file"
                className="hidden"
                accept="image/*"
                onChange={handleAvatarChange}
              />
              <FieldError />
            </Field>

            <Field name="fullName">
              <FieldLabel htmlFor="fullName">{t('users.action.form.full_name.label')}</FieldLabel>
              <Input
                id="fullName"
                name="fullName"
                placeholder={t('users.action.form.full_name.placeholder')}
                defaultValue={user.fullName ?? ''}
                aria-invalid={!!errors.fullName}
              />
              <FieldError />
            </Field>

            <Field data-disabled>
              <FieldLabel htmlFor="email">{t('users.action.form.email.label')}</FieldLabel>
              <Input id="email" value={user.email} disabled />
              <FieldDescription>{t('users.profile.email_locked')}</FieldDescription>
            </Field>

            {progress && (
              <Field>
                <Progress value={progress.percentage} max={100} className="mt-2 h-2" />
              </Field>
            )}

            <Field orientation="responsive">
              <div className="flex gap-2">
                <SubmitButton>{t('users.action.actions.save')}</SubmitButton>
                {onClose && (
                  <Button type="button" variant="ghost" onClick={onClose}>
                    {t('users.action.actions.cancel')}
                  </Button>
                )}
              </div>
            </Field>

            <FormFailure>{t('users.profile.no_answer')}</FormFailure>
          </FieldGroup>
        </FieldSet>
      )}
    </Form>
  )
}
