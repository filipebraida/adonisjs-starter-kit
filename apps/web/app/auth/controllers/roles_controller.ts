import type { HttpContext } from '@adonisjs/core/http'

import CreateRole from '#auth/actions/create_role'
import DeleteRole from '#auth/actions/delete_role'
import UpdateRoleCapabilities from '#auth/actions/update_role_capabilities'
import RolePolicy from '#auth/policies/role_policy'
import RolesMatrix from '#auth/queries/roles_matrix'
import { createRoleValidator, updateRoleCapabilitiesValidator } from '#auth/validators/roles'
import { currentImpersonation } from '#core/utils/impersonation'

/** The roles and what they grant: roles in code are shown, institutional ones are created, edited and deleted here. */
export default class RolesController {
  async index({ auth, bouncer, inertia, session }: HttpContext) {
    await bouncer.with(RolePolicy).authorize('viewList')

    const mark = currentImpersonation(session, auth.user?.id)
    return inertia.render('auth/roles/index', {
      ...(await new RolesMatrix().handle()),
      canManage: await bouncer.with(RolePolicy).allows('manage', mark),
    })
  }

  async create({ auth, bouncer, inertia, session }: HttpContext) {
    const mark = currentImpersonation(session, auth.user?.id)
    await bouncer.with(RolePolicy).authorize('manage', mark)

    return inertia.modal('auth/roles/create', {}, { route: 'roles.index' })
  }

  async store({ auth, bouncer, request, response, session }: HttpContext) {
    const mark = currentImpersonation(session, auth.user?.id)
    await bouncer.with(RolePolicy).authorize('manage', mark)

    const { name } = await request.validateUsing(createRoleValidator)
    await new CreateRole().handle({ name, executor: auth.getUserOrFail() })

    return response.redirect().toRoute('roles.index')
  }

  async update({ auth, bouncer, params, request, response, session }: HttpContext) {
    const mark = currentImpersonation(session, auth.user?.id)
    await bouncer.with(RolePolicy).authorize('manage', mark)

    const { capabilities } = await request.validateUsing(updateRoleCapabilitiesValidator)
    await new UpdateRoleCapabilities().handle({
      role: params.id,
      capabilities,
      executor: auth.getUserOrFail(),
    })

    return response.redirect().toRoute('roles.index')
  }

  async destroy({ auth, bouncer, i18n, params, response, session }: HttpContext) {
    const mark = currentImpersonation(session, auth.user?.id)
    await bouncer.with(RolePolicy).authorize('manage', mark)

    await new DeleteRole().handle({ role: params.id, executor: auth.getUserOrFail() })

    session.flash('success', i18n.t('auth.roles.deleted', { role: params.id }))
    return response.redirect().toRoute('roles.index')
  }
}
