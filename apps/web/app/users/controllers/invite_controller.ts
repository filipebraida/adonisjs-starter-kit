import type { HttpContext } from '@adonisjs/core/http'

import InviteUser from '#users/actions/invite_user'
import { institutionalRoles } from '#auth/queries/roles_query'
import { currentImpersonation } from '#core/utils/impersonation'
import UserPolicy from '#users/policies/user_policy'
import { inviteUserValidator } from '#users/validators/users'

/**
 * The invite form and its submit, which creates the account and mails the
 * invitee a link to choose a password.
 */
export default class InviteController {
  public async show({ auth, bouncer, inertia, session }: HttpContext) {
    await bouncer.with(UserPolicy).authorize('invite')
    const mark = currentImpersonation(session, auth.user!.id)

    return inertia.modal(
      'users/invite',
      {
        institutionalRoles: await institutionalRoles(),
        canManageRoles: await bouncer.with(UserPolicy).allows('manageRoles', mark),
        canGrantAdmin: await bouncer.with(UserPolicy).allows('grantAdmin', mark),
      },
      { route: 'users.index' }
    )
  }

  public async store({ auth, i18n, bouncer, request, response, session }: HttpContext) {
    await bouncer.with(UserPolicy).authorize('invite')

    const payload = await request.validateUsing(inviteUserValidator)
    await bouncer
      .with(UserPolicy)
      .authorize('startWithRole', payload.role, currentImpersonation(session, auth.user!.id))

    await new InviteUser().handle({
      email: payload.email,
      role: payload.role,
      description: payload.description,
      executor: auth.user!,
      i18n,
    })

    session.flash('success', i18n.t('users.invite.toast.title', { email: payload.email }))
    return response.redirect().toRoute('users.index')
  }
}
