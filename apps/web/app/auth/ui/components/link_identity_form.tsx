import { Link } from '@adonisjs/inertia/react'
import { usePage } from '@inertiajs/react'

import { Field, FieldError, Form } from '#core/ui/components/form'
import { PasswordInput } from '#core/ui/components/password_input'
import { useTranslation } from '#core/ui/hooks/use_translation'

import { Alert, AlertDescription } from '@workspace/ui/components/alert'
import { Button } from '@workspace/ui/components/button'
import { FieldGroup, FieldLabel, FieldSet } from '@workspace/ui/components/field'

interface Props {
  provider: string
  email: string
  /** The password, the mailed link, or nothing more once that link was opened. */
  ask: 'password' | 'mail' | 'nothing'
}

/** Confirms that a provider may open an account that already exists. */
export function LinkIdentityForm({ provider, email, ask }: Props) {
  const { t } = useTranslation()
  const { error: errorMessage, success: sentMessage } = usePage().flash

  return (
    <Form
      route={ask === 'mail' ? 'social.link.mail.handle' : 'social.link.handle'}
      resetOnError={['currentPassword']}
      className="flex flex-col gap-6"
    >
      {({ processing }) => (
        <>
          <div className="flex flex-col items-center gap-2 text-center">
            <h1 className="text-2xl font-bold">{t('auth.link_identity.title')}</h1>
            <p className="text-balance text-sm text-muted-foreground">
              {t(`auth.link_identity.description.${ask}`, { email, provider })}
            </p>
          </div>

          {sentMessage && (
            <Alert variant="success" role="status">
              <AlertDescription>{sentMessage}</AlertDescription>
            </Alert>
          )}

          <FieldSet>
            <FieldGroup>
              {ask === 'password' && (
                <Field name="currentPassword">
                  <div className="flex items-center">
                    <FieldLabel htmlFor="currentPassword">
                      {t('auth.link_identity.form.password.label')}
                    </FieldLabel>
                    <Link
                      route="auth.forgot_password.show"
                      className="ml-auto text-sm underline-offset-4 hover:underline"
                    >
                      {t('auth.signin.actions.forgot_password')}
                    </Link>
                  </div>
                  <PasswordInput
                    id="currentPassword"
                    name="currentPassword"
                    autoComplete="current-password"
                    required
                  />
                  <FieldError />
                </Field>
              )}

              <Field orientation="responsive">
                <Button type="submit" className="w-full" disabled={processing}>
                  {ask === 'mail'
                    ? t('auth.link_identity.actions.send_link')
                    : t('auth.link_identity.actions.submit')}
                </Button>
              </Field>

              <FieldError errors={errorMessage ? [{ message: errorMessage }] : []} />
            </FieldGroup>
          </FieldSet>

          <div className="text-center text-sm">
            <Link route="auth.sign_in.show" className="underline underline-offset-4">
              {t('auth.link_identity.actions.cancel')}
            </Link>
          </div>
        </>
      )}
    </Form>
  )
}
