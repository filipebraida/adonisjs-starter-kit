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
  const formRef = useRef<FormRef>(null)

  return (
    <PageModal
      title={t('users.action.create.title')}
      description={t('users.action.create.description')}
    >
      {({ close }) => (
        <Form
          ref={formRef}
          guard
          route="users.store"
          options={{ preserveScroll: true }}
          resetOnError={['password', 'passwordConfirmation']}
          onSuccess={() => {
            const { fullName, email } = formRef.current?.getData() ?? {}
            close()
            toast.success(t('users.action.toast.title'), { description: fullName || email })
          }}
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
              <FormFailure className="mt-4">{t('users.action.create.no_answer')}</FormFailure>
            </>
          )}
        </Form>
      )}
    </PageModal>
  )
}
