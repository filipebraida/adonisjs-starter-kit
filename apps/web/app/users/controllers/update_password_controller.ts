import type { HttpContext } from '@adonisjs/core/http'

import UpdatePassword from '#users/actions/update_password'
import { currentImpersonation } from '#auth/enums/impersonation'
import UserPolicy from '#users/policies/user_policy'
import { updatePasswordValidator } from '#users/validators/users'

/** Changes the signed-in user's own password from the settings page. */
export default class UpdatePasswordController {
  public async handle({ auth, bouncer, i18n, request, response, session }: HttpContext) {
    const user = auth.getUserOrFail()

    await bouncer
      .with(UserPolicy)
      .authorize('changePassword', currentImpersonation(session, user.id))

    const payload = await request.validateUsing(updatePasswordValidator)

    const updated = await new UpdatePassword().handle({
      target: user,
      currentPassword: payload.currentPassword,
      password: payload.password,
    })

    // The new password ends every session of the account; this one is renewed.
    await auth.use('web').login(updated)

    session.flash(
      'success',
      i18n.t('users.action.toast.settings_updated', { setting: i18n.t('users.layout.password') })
    )
    return response.redirect().toRoute('settings.index')
  }
}
