import type { HttpContext } from '@adonisjs/core/http'

import UpdateProfile from '#users/actions/update_profile'
import UserPolicy from '#users/policies/user_policy'
import { updateProfileValidator } from '#users/validators/users'

/** Updates the signed-in user's own name and avatar from the settings page. */
export default class UpdateProfileController {
  public async handle({ auth, bouncer, i18n, request, response, session }: HttpContext) {
    const user = auth.getUserOrFail()

    await bouncer.with(UserPolicy).authorize('updateProfile', user)

    const payload = await request.validateUsing(updateProfileValidator)

    await new UpdateProfile().handle({
      target: user,
      fullName: payload.fullName,
      avatar: payload.avatar,
    })

    session.flash(
      'success',
      i18n.t('users.action.toast.settings_updated', { setting: i18n.t('users.layout.profile') })
    )
    return response.redirect().toRoute('settings.index')
  }
}
