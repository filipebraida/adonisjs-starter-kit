import { useState } from 'react'

import { Field, FieldError, Form } from '#core/ui/components/form'
import { FormFailure } from '#core/ui/components/form_failure'
import { SubmitButton } from '#core/ui/components/submit_button'
import { useTranslation } from '#core/ui/hooks/use_translation'
import { PasswordInput } from '#core/ui/components/password_input'

import { Button } from '@workspace/ui/components/button'
import { FieldGroup, FieldLabel, FieldSet } from '@workspace/ui/components/field'

import { toast } from '#core/ui/app/toast'

/** `onClose` closes the form back to reading: after a save, and on Cancel. */
export function PasswordForm({ onClose }: { onClose?: () => void }) {
  const { t } = useTranslation()

  // The confirmation stays disabled until a password is typed.
  const [hasPassword, setHasPassword] = useState(false)

  return (
    <Form
      route="password.update"
      options={{ preserveScroll: true }}
      className="space-y-4"
      resetOnError
      onError={() => setHasPassword(false)}
      onSuccess={() => {
        onClose?.()

        toast.success(t('users.action.toast.type_success'), {
          description: t('users.action.toast.settings_updated', {
            setting: t('users.layout.password'),
          }),
        })
      }}
    >
      {({ errors }) => (
        <FieldSet>
          <FieldGroup>
            <Field name="currentPassword">
              <FieldLabel htmlFor="currentPassword">
                {t('users.action.form.current_password.label')}
              </FieldLabel>
              <PasswordInput
                id="currentPassword"
                name="currentPassword"
                autoComplete="current-password"
                aria-invalid={!!errors.currentPassword}
              />
              <FieldError />
            </Field>

            <Field name="password">
              <FieldLabel htmlFor="password">{t('users.password.new')}</FieldLabel>
              <PasswordInput
                id="password"
                name="password"
                autoComplete="new-password"
                placeholder={t('users.action.form.password.placeholder')}
                onChange={(event) => setHasPassword(event.target.value !== '')}
                aria-invalid={!!errors.password}
              />
              <FieldError />
            </Field>

            <Field name="passwordConfirmation">
              <FieldLabel htmlFor="passwordConfirmation">
                {t('users.action.form.password_confirmation.label')}
              </FieldLabel>
              <PasswordInput
                id="passwordConfirmation"
                name="passwordConfirmation"
                autoComplete="new-password"
                disabled={!hasPassword}
                placeholder={t('users.action.form.password_confirmation.placeholder')}
                aria-invalid={!!errors.passwordConfirmation}
              />
              <FieldError />
            </Field>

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

            <FormFailure>{t('users.password.no_answer')}</FormFailure>
          </FieldGroup>
        </FieldSet>
      )}
    </Form>
  )
}
