import { Link } from '@adonisjs/inertia/react'

import { Field, FieldError, Form } from '#core/ui/components/form'
import { FormFailure } from '#core/ui/components/form_failure'
import { SubmitButton } from '#core/ui/components/submit_button'
import { useTranslation } from '#core/ui/hooks/use_translation'
import { PasswordInput } from '#core/ui/components/password_input'

import { cn } from '@workspace/ui/lib/utils'
import { Checkbox } from '@workspace/ui/components/checkbox'
import {
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldSet,
} from '@workspace/ui/components/field'

export function ResetPasswordForm({
  token,
  hasLinkedAccounts,
  className,
}: {
  token: string
  hasLinkedAccounts: boolean
  className?: string
}) {
  const { t } = useTranslation()

  return (
    <Form
      route="auth.reset_password.handle"
      routeParams={{ token }}
      resetOnSuccess={['password', 'passwordConfirmation']}
      resetOnError={['password', 'passwordConfirmation']}
      className={cn('flex flex-col gap-6', className)}
    >
      <>
        <div className="flex flex-col items-center gap-2 text-center">
          <h1 className="text-2xl font-bold">{t('auth.reset_password.title')}</h1>
          <p className="text-balance text-sm text-muted-foreground">
            {t('auth.reset_password.description')}
          </p>
        </div>

        <FieldSet>
          <FieldGroup>
            <Field name="password">
              <FieldLabel htmlFor="password">
                {t('auth.reset_password.form.password.label')}
              </FieldLabel>
              <PasswordInput id="password" name="password" autoComplete="new-password" required />
              <FieldError />
            </Field>

            <Field name="passwordConfirmation">
              <FieldLabel htmlFor="passwordConfirmation">
                {t('auth.reset_password.form.password_confirmation.label')}
              </FieldLabel>
              <PasswordInput
                id="passwordConfirmation"
                name="passwordConfirmation"
                autoComplete="new-password"
                required
              />
              <FieldError />
            </Field>

            {hasLinkedAccounts && (
              <Field name="unlinkIdentities" orientation="horizontal">
                <Checkbox
                  id="unlinkIdentities"
                  name="unlinkIdentities"
                  aria-describedby="unlinkIdentities-description"
                />
                <FieldContent>
                  <FieldLabel htmlFor="unlinkIdentities">
                    {t('auth.reset_password.form.unlink_identities.label')}
                  </FieldLabel>
                  <FieldDescription id="unlinkIdentities-description">
                    {t('auth.reset_password.form.unlink_identities.description')}
                  </FieldDescription>
                </FieldContent>
              </Field>
            )}

            <Field orientation="responsive">
              <SubmitButton className="w-full">
                {t('auth.reset_password.actions.submit')}
              </SubmitButton>
            </Field>

            <FormFailure>
              {t('auth.reset_password.no_answer')}{' '}
              <Link route="auth.sign_in.show">{t('auth.reset_password.actions.sign_in')}</Link>
            </FormFailure>
          </FieldGroup>
        </FieldSet>
      </>
    </Form>
  )
}
