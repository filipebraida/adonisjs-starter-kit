import { Button } from '@workspace/ui/components/button'
import { FieldDescription, FieldLabel } from '@workspace/ui/components/field'
import { Input } from '@workspace/ui/components/input'

import { Field, FieldError, Form } from '#core/ui/components/form'
import { FormFailure } from '#core/ui/components/form_failure'
import { initialFocus } from '#core/ui/components/initial_focus'
import { PageModal } from '#core/ui/components/page_modal'
import { SubmitButton } from '#core/ui/components/submit_button'
import { useTranslation } from '#core/ui/hooks/use_translation'

export default function CreateRolePage() {
  const { t } = useTranslation()

  return (
    <PageModal
      title={t('auth.roles.create.title')}
      description={t('auth.roles.create.description')}
    >
      {({ close }) => (
        <Form route="roles.store" options={{ preserveScroll: true }} onSuccess={close}>
          {({ errors }) => (
            <>
              <Field name="name">
                <FieldLabel htmlFor="name">{t('auth.roles.create.label')}</FieldLabel>
                <Input
                  ref={initialFocus}
                  id="name"
                  name="name"
                  placeholder={t('auth.roles.create.placeholder')}
                  aria-invalid={!!errors.name}
                />
                <FieldDescription>{t('auth.roles.create.hint')}</FieldDescription>
                <FieldError />
              </Field>

              <footer className="flex justify-end gap-2 pt-4">
                <Button type="button" variant="outline" onClick={close}>
                  {t('auth.roles.cancel')}
                </Button>
                <SubmitButton>{t('auth.roles.create.submit')}</SubmitButton>
              </footer>
              <FormFailure className="mt-4">{t('auth.roles.create.no_answer')}</FormFailure>
            </>
          )}
        </Form>
      )}
    </PageModal>
  )
}
