import type { HttpContext } from '@adonisjs/core/http'
import { urlFor } from '@adonisjs/core/services/url_builder'

import CreateUser from '#users/actions/create_user'
import DeleteUser from '#users/actions/delete_user'
import UpdateUser from '#users/actions/update_user'
import User from '#auth/models/user'
import { institutionalRoles } from '#auth/queries/roles_query'
import { backToList } from '#core/utils/back_to_list'
import { currentImpersonation } from '#core/utils/impersonation'
import ImpersonatePolicy from '#users/policies/impersonate_policy'
import UserPolicy from '#users/policies/user_policy'
import ListUsers from '#users/queries/list_users'
import UserTransformer from '#users/transformers/user_transformer'
import { createUserValidator, editUserValidator, listUserValidator } from '#users/validators/users'

/** User management for admins: list, create, edit and delete, with forms in modals over the list. */
export default class UsersController {
  public async index({ auth, bouncer, inertia, request, session }: HttpContext) {
    await bouncer.with(UserPolicy).authorize('viewList')

    const payload = await request.validateUsing(listUserValidator)

    const users = await new ListUsers().handle(
      { q: payload.q, roles: payload.roles, sort: payload.sort, order: payload.order },
      { page: payload.page ?? 1, perPage: payload.perPage ?? 10 }
    )

    const usersData = users.all()
    await User.preComputeUrls(usersData)

    // What this screen lets the signed-in user do, decided by the policies: per page and per row.
    const policy = bouncer.with(UserPolicy)
    const mark = currentImpersonation(session, auth.user!.id)
    const rowCan = Object.fromEntries(
      await Promise.all(
        usersData.map(async (user) => [
          user.id,
          {
            update: await policy.allows('update', user, mark),
            delete: await policy.allows('delete', user),
            impersonate: await bouncer.with(ImpersonatePolicy).allows('create', user, mark),
          },
        ])
      )
    )

    return inertia.render('users/index', {
      users: UserTransformer.paginate(usersData, users.getMeta()).useVariant('forList'),
      can: {
        create: await policy.allows('create'),
        invite: await policy.allows('invite'),
        viewActivity: await policy.allows('viewActivity'),
      },
      rowCan,
      // null, not undefined: a partial reload keeps a missing prop's old value.
      q: payload.q ?? null,
      selectedRoles: payload.roles ?? [],
      institutionalRoles: await institutionalRoles(),
      sort: payload.sort ?? null,
      order: payload.order ?? null,
    })
  }

  public async create({ auth, bouncer, inertia, session }: HttpContext) {
    await bouncer.with(UserPolicy).authorize('create')
    const mark = currentImpersonation(session, auth.user!.id)

    return inertia.modal(
      'users/create',
      {
        institutionalRoles: await institutionalRoles(),
        canManageRoles: await bouncer.with(UserPolicy).allows('manageRoles', mark),
        canGrantAdmin: await bouncer.with(UserPolicy).allows('grantAdmin', mark),
      },
      { route: 'users.index' }
    )
  }

  public async store({ auth, bouncer, i18n, request, response, session }: HttpContext) {
    await bouncer.with(UserPolicy).authorize('create')

    const payload = await request.validateUsing(createUserValidator)
    await bouncer
      .with(UserPolicy)
      .authorize('startWithRole', payload.role, currentImpersonation(session, auth.user!.id))

    await new CreateUser().handle({
      fullName: payload.fullName,
      email: payload.email,
      role: payload.role,
      password: payload.password,
      executor: auth.user!,
    })

    session.flash(
      'success',
      i18n.t('users.action.toast.title', { name: payload.fullName || payload.email })
    )
    return response.redirect().toRoute('users.index')
  }

  public async edit({ auth, bouncer, inertia, params, session }: HttpContext) {
    const user = await User.findOrFail(params.id)
    await user.load('roles')

    const mark = currentImpersonation(session, auth.user!.id)
    await bouncer.with(UserPolicy).authorize('update', user, mark)

    return inertia.modal(
      'users/edit',
      {
        user: UserTransformer.transform(user).useVariant('forEdit'),
        isSelf: user.id === auth.user!.id,
        institutionalRoles: await institutionalRoles(),
        canManageRoles: await bouncer.with(UserPolicy).allows('manageRoles', mark),
        canGrantAdmin: await bouncer.with(UserPolicy).allows('grantAdmin', mark),
      },
      { route: 'users.index' }
    )
  }

  public async update(ctx: HttpContext) {
    const { auth, bouncer, i18n, params, request, session } = ctx
    const user = await User.findOrFail(params.id)

    const mark = currentImpersonation(session, auth.user!.id)
    await bouncer.with(UserPolicy).authorize('update', user, mark)

    const payload = await request.validateUsing(editUserValidator, { meta: { userId: params.id } })

    const updated = await new UpdateUser().handle({
      target: user,
      fullName: payload.fullName,
      email: payload.email,
      role: payload.role,
      password: payload.password,
      currentPassword: payload.currentPassword,
      executor: auth.user!,
    })

    // One's own new password ends every session of the account; this one is renewed.
    if (payload.password && updated.id === auth.user!.id) await auth.use('web').login(updated)

    session.flash('success', i18n.t('users.action.toast.title', { name: updated.email }))
    return backToList(ctx, urlFor('users.index'))
  }

  public async destroy(ctx: HttpContext) {
    const { bouncer, i18n, params, session } = ctx
    const user = await User.findOrFail(params.id)

    await bouncer.with(UserPolicy).authorize('delete', user)

    await new DeleteUser().handle({ target: user })

    session.flash('success', i18n.t('users.delete.toast.title', { email: user.email }))
    return backToList(ctx, urlFor('users.index'))
  }
}
