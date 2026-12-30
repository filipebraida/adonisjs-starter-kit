import { Button } from '@workspace/ui/components/button'

import { Form } from '#core/ui/components/form'
import { PageModal } from '#core/ui/components/page_modal'
import { SubmitButton } from '#core/ui/components/submit_button'
import { useTranslation } from '#core/ui/hooks/use_translation'
import UserFormFields from '#users/ui/components/user_form_fields'
import { userRoles } from '#users/ui/components/users_types'
import { ROLES } from '#auth/enums/role'

import type { InertiaProps } from '#core/ui/app/types'

type PageProps = InertiaProps<{
  institutionalRoles: string[]
  canManageRoles: boolean
  canGrantAdmin: boolean
}>

export default function CreateUserPage({
  institutionalRoles,
  canManageRoles,
  canGrantAdmin,
}: PageProps) {
  const { t } = useTranslation()

  return (
    <PageModal
      title={t('users.action.create.title')}
      description={t('users.action.create.description')}
    >
      {({ close }) => (
        <Form
          guard
          route="users.store"
          options={{ preserveScroll: true }}
          resetOnError={['password', 'passwordConfirmation']}
          onSuccess={close}
        >
          {({ errors }) => (
            <>
              <UserFormFields
                defaults={{ fullName: '', email: '', role: ROLES.USER }}
                errors={errors}
                roles={userRoles(t, institutionalRoles, { canManageRoles, canGrantAdmin })}
              />

              <footer className="flex justify-end gap-2 pt-4">
                <Button type="button" variant="outline" onClick={close}>
                  {t('users.action.actions.cancel')}
                </Button>
                <SubmitButton>{t('users.action.actions.add')}</SubmitButton>
              </footer>
            </>
          )}
        </Form>
      )}
    </PageModal>
  )
}
