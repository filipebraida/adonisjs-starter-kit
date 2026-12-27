import { Link } from '@adonisjs/inertia/react'
import { CircleCheck } from 'lucide-react'

import { Field, FieldError, Form } from '#core/ui/components/form'
import { FormFailure } from '#core/ui/components/form_failure'
import { SubmitButton } from '#core/ui/components/submit_button'
import { useTranslation } from '#core/ui/hooks/use_translation'

import { useFormFlash } from '#auth/ui/hooks/use_form_flash'

import { cn } from '@workspace/ui/lib/utils'
import { Input } from '@workspace/ui/components/input'
import { FieldSet, FieldGroup, FieldLabel } from '@workspace/ui/components/field'
import { Alert, AlertDescription } from '@workspace/ui/components/alert'

export function ForgotPasswordForm({ className }: { className?: string }) {
  const { t } = useTranslation()
  // A reset link that is unknown or expired sends the visitor back here with an error.
  const { error: errorMessage, success: sentMessage, untilJudged } = useFormFlash()

  return (
    <Form
      route="auth.forgot_password.handle"
      className={cn('flex flex-col gap-6', className)}
      resetOnSuccess
      {...untilJudged}
    >
      <>
        <div className="flex flex-col items-center gap-2 text-center">
          <h1 className="text-title">{t('auth.forgot_password.title')}</h1>
          <p className="text-balance text-sm text-muted-foreground">
            {t('auth.forgot_password.description')}
          </p>
        </div>

        {sentMessage && (
          <Alert variant="success" role="status">
            <CircleCheck aria-hidden />
            <AlertDescription>{sentMessage}</AlertDescription>
          </Alert>
        )}

        <FieldSet>
          <FieldGroup>
            <Field name="email">
              <FieldLabel htmlFor="email">{t('auth.forgot_password.form.email.label')}</FieldLabel>
              <Input
                id="email"
                name="email"
                type="email"
                placeholder={t('auth.forgot_password.form.email.placeholder')}
                required
              />
              <FieldError />
            </Field>

            <FieldError errors={errorMessage ? [{ message: errorMessage }] : []} />

            <Field orientation="responsive">
              <SubmitButton className="w-full">
                {t('auth.forgot_password.actions.submit')}
              </SubmitButton>
            </Field>

            <FormFailure>{t('auth.forgot_password.no_answer')}</FormFailure>
          </FieldGroup>
        </FieldSet>

        <div className="text-center text-sm">
          {t('auth.forgot_password.back_to_login.text')}{' '}
          <Link route="auth.sign_in.show" className="underline underline-offset-4">
            {t('auth.forgot_password.back_to_login.login')}
          </Link>
        </div>
      </>
    </Form>
  )
}
