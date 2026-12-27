import { useRef } from 'react'
import { type FormRef } from '@adonisjs/inertia/react'

import { Button } from '@workspace/ui/components/button'
import { toast } from '#core/ui/app/toast'

import { Form } from '#core/ui/components/form'
import { FormFailure } from '#core/ui/components/form_failure'
import { PageModal } from '#core/ui/components/page_modal'
import { SubmitButton } from '#core/ui/components/submit_button'
import { useTranslation } from '#core/ui/hooks/use_translation'
import UserFormFields from '#users/ui/components/user_form_fields'
import { userRoles } from '#users/ui/components/users_types'
import { displayRole, ROLES } from '#auth/enums/role'

import type { InertiaProps } from '#core/ui/app/types'
import type { Data } from '@generated/data'

type PageProps = InertiaProps<{
  user: Data.Users.User.Variants['forEdit']
  /** Editing one's own account: its e-mail and password ask for the current password. */
  isSelf: boolean
  institutionalRoles: string[]
  canManageRoles: boolean
  canGrantAdmin: boolean
}>

export default function EditUserPage({
  user,
  isSelf,
  institutionalRoles,
  canManageRoles,
  canGrantAdmin,
}: PageProps) {
  const { t } = useTranslation()
  const currentRole = displayRole(user.roles) ?? ROLES.USER
  // Without managing roles the role can only stay as it is: keep the current one on offer.
  const allowed = userRoles(t, institutionalRoles, { canManageRoles, canGrantAdmin })
  const roles = userRoles(t, institutionalRoles).filter(
    ({ value }) => value === currentRole || allowed.some((role) => role.value === value)
  )
  const formRef = useRef<FormRef>(null)

  return (
    <PageModal
      title={t('users.action.edit.title')}
      description={t('users.action.edit.description')}
    >
      {({ close }) => (
        <Form
          ref={formRef}
          guard
          route="users.update"
          routeParams={{ id: user.id }}
          options={{ preserveScroll: true }}
          resetOnError={['password', 'passwordConfirmation', 'currentPassword']}
          onSuccess={() => {
            const { email } = formRef.current?.getData() ?? {}
            close()
            toast.success(t('users.action.toast.title'), { description: email })
          }}
        >
          {({ errors }) => (
            <>
              <UserFormFields
                defaults={{
                  fullName: user.fullName ?? '',
                  email: user.email,
                  role: currentRole,
                }}
                errors={errors}
                roles={roles}
                confirmsPassword={isSelf}
              />

              <footer className="flex justify-end gap-2 pt-4">
                <Button type="button" variant="outline" onClick={close}>
                  {t('users.action.actions.cancel')}
                </Button>
                <SubmitButton>{t('users.action.actions.save')}</SubmitButton>
              </footer>
              <div className="mt-4 empty:hidden">
                <FormFailure>{t('users.action.edit.no_answer')}</FormFailure>
              </div>
            </>
          )}
        </Form>
      )}
    </PageModal>
  )
}
