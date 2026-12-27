import { useState } from 'react'
import { Head } from '@inertiajs/react'
import { ModalLink } from 'adonis-inertia-modal/react'
import { AlertTriangle, ShieldPlus } from 'lucide-react'

import { Badge } from '@workspace/ui/components/badge'
import { Button, buttonVariants } from '@workspace/ui/components/button'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@workspace/ui/components/card'
import { Checkbox } from '@workspace/ui/components/checkbox'
import { Input } from '@workspace/ui/components/input'

import { urlFor } from '~/app/client'
import { toast } from '#core/ui/app/toast'
import type { InertiaProps } from '#core/ui/app/types'
import AdminLayout from '#core/ui/layouts/admin'
import { ConfirmDialog } from '#core/ui/components/confirm_dialog'
import { Field, FieldError, Form } from '#core/ui/components/form'
import { FormFailure } from '#core/ui/components/form_failure'
import Heading from '#core/ui/components/heading'
import { Main } from '#core/ui/components/main'
import { SubmitButton } from '#core/ui/components/submit_button'
import { useConfirmedRequest } from '#core/ui/hooks/use_confirmed_request'
import { useTranslation } from '#core/ui/hooks/use_translation'

import type { RoleInMatrix } from '#auth/queries/roles_matrix'
import {
  byDomain,
  capabilityLabel,
  domainLabel,
  roleDescription,
  roleName,
} from '#auth/ui/components/role_labels'

type PageProps = InertiaProps<{
  roles: RoleInMatrix[]
  vocabulary: string[]
  canManage: boolean
}>

export default function RolesPage({ roles, vocabulary, canManage }: PageProps) {
  const { t } = useTranslation()

  return (
    <AdminLayout breadcrumbs={[{ label: t('auth.roles.title') }]}>
      <Head title={t('auth.roles.title')} />
      <Main>
        <Heading title={t('auth.roles.title')} description={t('auth.roles.description')}>
          {canManage && (
            <ModalLink href={urlFor('roles.create')} className={buttonVariants({ size: 'sm' })}>
              <span>{t('auth.roles.create.submit')}</span>
              <ShieldPlus size={18} />
            </ModalLink>
          )}
        </Heading>

        <div className="space-y-4 py-1">
          {roles.map((role) => (
            <RoleCard key={role.name} role={role} vocabulary={vocabulary} canManage={canManage} />
          ))}
        </div>
      </Main>
    </AdminLayout>
  )
}

function RoleCard({
  role,
  vocabulary,
  canManage,
}: {
  role: RoleInMatrix
  vocabulary: string[]
  canManage: boolean
}) {
  const { t } = useTranslation()
  const [editing, setEditing] = useState(false)

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <span className={role.structural ? undefined : 'font-mono'}>
            {roleName(t, role.name)}
          </span>
          <Badge variant={role.structural ? 'secondary' : 'outline'}>
            {role.structural ? t('auth.roles.structural') : t('auth.roles.institutional')}
          </Badge>
        </CardTitle>
        <CardAction>
          <div className="flex items-center gap-3">
            <span className="whitespace-nowrap text-sm text-muted-foreground">
              {t('auth.roles.members', { total: role.members })}
            </span>
            {canManage && !role.structural && !editing && (
              <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                {t('auth.roles.edit')}
              </Button>
            )}
          </div>
        </CardAction>
      </CardHeader>

      <CardContent>
        {editing ? (
          <EditCapabilities role={role} vocabulary={vocabulary} onClose={() => setEditing(false)} />
        ) : (
          <ReadCapabilities role={role} />
        )}
      </CardContent>
    </Card>
  )
}

function ReadCapabilities({ role }: { role: RoleInMatrix }) {
  const { t } = useTranslation()

  return (
    <>
      {role.structural && (
        <p className="mb-3 text-sm text-muted-foreground">
          {roleDescription(t, role.name)} {t('auth.roles.in_code')}
        </p>
      )}
      {role.capabilities.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('auth.roles.no_capabilities')}</p>
      ) : (
        <div className="space-y-3">
          {byDomain(role.capabilities).map(([domain, capabilities]) => (
            <div key={domain}>
              <div className="mb-1 text-xs font-medium text-muted-foreground">
                {domainLabel(t, domain)}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {capabilities.map((capability) => (
                  <Badge key={capability} variant="outline" title={capability}>
                    {capabilityLabel(t, capability)}
                  </Badge>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  )
}

function EditCapabilities({
  role,
  vocabulary,
  onClose,
}: {
  role: RoleInMatrix
  vocabulary: string[]
  onClose: () => void
}) {
  const { t } = useTranslation()
  const unknown = role.capabilities.filter((capability) => !vocabulary.includes(capability))

  return (
    <Form
      route="roles.update"
      routeParams={{ id: role.name }}
      guard
      // With nothing ticked the browser sends no list at all, which is not an empty one.
      transform={(data: { capabilities?: string[] }) => ({ capabilities: data.capabilities ?? [] })}
      options={{ preserveScroll: true }}
      onSuccess={onClose}
      className="space-y-4"
    >
      {({ leave }) => (
        <>
          {byDomain(vocabulary).map(([domain, capabilities]) => (
            <fieldset key={domain}>
              <legend className="mb-1 text-xs font-medium text-muted-foreground">
                {domainLabel(t, domain)}
              </legend>
              <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                {capabilities.map((capability) => (
                  <label
                    key={capability}
                    className="flex items-center gap-2 text-sm"
                    title={capability}
                  >
                    <Checkbox
                      name="capabilities[]"
                      value={capability}
                      defaultChecked={role.capabilities.includes(capability)}
                    />
                    {capabilityLabel(t, capability)}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}

          {unknown.length > 0 && (
            <fieldset className="min-w-0 rounded-lg border border-dashed p-3">
              <legend className="px-1 text-sm font-medium">{t('auth.roles.unknown.title')}</legend>
              <div className="space-y-3 text-sm">
                <p className="text-muted-foreground">{t('auth.roles.unknown.description')}</p>
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {unknown.map((capability) => (
                    <label key={capability} className="flex items-center gap-2">
                      {/* Left ticked it is sent, and the server refuses the list: never dropped unseen. */}
                      <Checkbox name="capabilities[]" value={capability} defaultChecked />
                      <code className="min-w-0 break-all text-xs">{capability}</code>
                    </label>
                  ))}
                </div>
                <p>{t('auth.roles.unknown.hint')}</p>
              </div>
            </fieldset>
          )}

          <Field name="capabilities">
            <FieldError />
          </Field>

          <div className="flex items-center gap-2 border-t pt-3">
            <SubmitButton size="sm">{t('auth.roles.save')}</SubmitButton>
            <Button type="button" variant="ghost" size="sm" onClick={() => leave(onClose)}>
              {t('auth.roles.cancel')}
            </Button>
            <DeleteRole role={role} />
          </div>

          <FormFailure>{t('auth.roles.no_answer')}</FormFailure>
        </>
      )}
    </Form>
  )
}

function DeleteRole({ role }: { role: RoleInMatrix }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const hasMembers = role.members > 0

  return (
    <div className="ml-auto flex items-center gap-2">
      {hasMembers && (
        <span className="text-xs text-muted-foreground">
          {t('auth.roles.delete_blocked', { total: role.members })}
        </span>
      )}
      <Button
        type="button"
        variant="destructive"
        size="sm"
        disabled={hasMembers}
        onClick={() => setOpen(true)}
      >
        {t('auth.roles.delete')}
      </Button>

      {/* Gone when closed, with what was typed and what the last try told. */}
      {open && <DeleteRoleDialog role={role} onClose={() => setOpen(false)} />}
    </div>
  )
}

function DeleteRoleDialog({ role, onClose }: { role: RoleInMatrix; onClose: () => void }) {
  const { t } = useTranslation()
  const [typed, setTyped] = useState('')
  const { send, processing, noAnswer } = useConfirmedRequest(
    'delete',
    urlFor('roles.destroy', { id: role.name }),
    {
      onClose,
      onSuccess: () => toast.success(t('auth.roles.deleted'), { description: role.name }),
    }
  )

  return (
    <ConfirmDialog
      open
      onOpenChange={onClose}
      destructive
      disabled={typed.trim() !== role.name}
      cancelBtnText={t('auth.roles.cancel')}
      confirmText={t('auth.roles.delete')}
      isLoading={processing}
      noAnswer={noAnswer && t('auth.roles.delete_no_answer')}
      handleConfirm={send}
      title={
        <span className="flex items-center gap-2 text-destructive">
          <AlertTriangle className="mr-1 inline-block stroke-destructive" size={18} />
          <span>{t('auth.roles.delete')}</span>
        </span>
      }
      desc={
        <div className="space-y-3">
          <p>{t('auth.roles.delete_confirm', { role: role.name })}</p>
          <Input
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            placeholder={role.name}
            aria-label={t('auth.roles.delete_type', { role: role.name })}
          />
          <p className="text-xs text-muted-foreground">
            {t('auth.roles.delete_type', { role: role.name })}
          </p>
        </div>
      }
    />
  )
}
