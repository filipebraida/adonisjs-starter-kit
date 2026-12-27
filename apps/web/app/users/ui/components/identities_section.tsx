import { useState } from 'react'

import { Field, FieldError, Form } from '#core/ui/components/form'
import { FormFailure } from '#core/ui/components/form_failure'
import { PasswordInput } from '#core/ui/components/password_input'
import { SubmitButton } from '#core/ui/components/submit_button'
import { formatDate } from '#core/ui/format/date'
import { useTranslation } from '#core/ui/hooks/use_translation'

import { Button } from '@workspace/ui/components/button'
import { FieldGroup, FieldLabel } from '@workspace/ui/components/field'

import type { UserIdentityRow } from '#users/queries/list_user_identities'

interface Props {
  identities: UserIdentityRow[]
  /** Without a password there is nothing to confirm with, and a provider may be the only way in. */
  hasPassword: boolean
  /** False while an admin is acting as this user. */
  canChange: boolean
}

/** The providers that open the account. Linking and unlinking ask for the password in place. */
export function IdentitiesSection({ identities, hasPassword, canChange }: Props) {
  const { t } = useTranslation()

  return (
    <div className="space-y-4">
      {identities.map((identity) => (
        <IdentityItem
          key={identity.provider}
          identity={identity}
          canChange={canChange && hasPassword}
        />
      ))}
      {!(canChange && hasPassword) && (
        <p className="text-sm text-muted-foreground">
          {canChange ? t('users.identities.needs_password') : t('users.identities.impersonating')}
        </p>
      )}
    </div>
  )
}

function IdentityItem({ identity, canChange }: { identity: UserIdentityRow; canChange: boolean }) {
  const { t, language } = useTranslation()
  const [confirming, setConfirming] = useState(false)
  const { provider, linkedAt } = identity
  const name = t(`auth.social.providers.${provider}`)
  const action = linkedAt
    ? t('users.identities.unlink', { provider: name })
    : t('users.identities.link', { provider: name })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-medium">{name}</p>
          <p className="text-sm text-muted-foreground">
            {linkedAt
              ? t('users.identities.linked_since', {
                  date: formatDate(linkedAt, language, { dateStyle: 'medium' }),
                })
              : t('users.identities.not_linked')}
          </p>
        </div>
        {canChange && !confirming && (
          <Button variant="outline" size="sm" onClick={() => setConfirming(true)}>
            {action}
          </Button>
        )}
      </div>

      {canChange && confirming && (
        <Form
          route={linkedAt ? 'identities.destroy' : 'identities.store'}
          routeParams={{ provider }}
          resetOnError
          options={{ preserveScroll: true }}
          onSuccess={() => setConfirming(false)}
        >
          <FieldGroup
            onKeyDown={(event) => {
              if (event.key === 'Escape') setConfirming(false)
            }}
          >
            <Field name="currentPassword">
              <FieldLabel htmlFor={`${provider}-password`}>
                {t('users.action.form.current_password.label')}
              </FieldLabel>
              <PasswordInput
                id={`${provider}-password`}
                name="currentPassword"
                autoComplete="current-password"
                required
              />
              <FieldError />
            </Field>
            <div className="flex gap-2">
              <SubmitButton>{action}</SubmitButton>
              <Button type="button" variant="ghost" onClick={() => setConfirming(false)}>
                {t('users.action.actions.cancel')}
              </Button>
            </div>
            <FormFailure>
              {t(
                linkedAt ? 'users.identities.unlink_no_answer' : 'users.identities.link_no_answer',
                {
                  provider: name,
                }
              )}
            </FormFailure>
          </FieldGroup>
        </Form>
      )}
    </div>
  )
}
