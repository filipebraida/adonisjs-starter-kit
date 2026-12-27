import router from '@adonisjs/core/services/router'

import { controllers } from '#generated/controllers'
import { middleware } from '#start/kernel'

// The secret of a mailed link is url-safe text; anything else 404s before the lookup.
const LINK_SECRET = /^[\w-]+$/

router
  .get('/login', [controllers.auth.SignIn, 'show'])
  .use(middleware.guest())
  .as('auth.sign_in.show')
router.post('/login', [controllers.auth.SignIn, 'store']).as('auth.sign_in.handle')
router.post('/logout', [controllers.auth.SignOut]).as('auth.sign_out.handle')

router
  .get('/sign-up', [controllers.auth.SignUp, 'show'])
  .use(middleware.guest())
  .as('auth.sign_up.show')

router
  .post('/sign-up', [controllers.auth.SignUp, 'store'])
  .use(middleware.guest())
  .as('auth.sign_up.handle')
router
  .get('/forgot-password', [controllers.auth.ForgotPassword, 'show'])
  .as('auth.forgot_password.show')
  .use(middleware.guest())
router
  .post('/forgot-password', [controllers.auth.ForgotPassword, 'store'])
  .as('auth.forgot_password.handle')
// Open to who is signed in too: a social account sets its first password by the link.
router
  .get('/reset-password/:token', [controllers.auth.ResetPassword, 'show'])
  .where('token', LINK_SECRET)
  .use(middleware.credentialLink())
  .as('auth.reset_password.show')
router
  .post('/reset-password/:token', [controllers.auth.ResetPassword, 'store'])
  .where('token', LINK_SECRET)
  .use(middleware.credentialLink())
  .as('auth.reset_password.handle')

router
  .get('/:provider/redirect', [controllers.auth.RedirectToProvider])
  .where('provider', /google/)
  .as('social.create')
router
  .get('/:provider/callback', [controllers.auth.AuthenticateWithSocial])
  .where('provider', /google/)
  .as('social.callback')
// An identity whose e-mail is of an account it does not open: its owner confirms first.
router.get('/link-account', [controllers.auth.LinkIdentity, 'show']).as('social.link.show')
router.post('/link-account', [controllers.auth.LinkIdentity, 'store']).as('social.link.handle')
router
  .post('/link-account/mail', [controllers.auth.IdentityLinkMail, 'store'])
  .as('social.link.mail.handle')
router
  .get('/link-account/mail/:nonce', [controllers.auth.IdentityLinkMail, 'show'])
  .where('nonce', LINK_SECRET)
  .use(middleware.credentialLink())
  .as('social.link.mail.show')

router
  .post('/switch/:locale', () => {})
  .where('locale', /^[a-z]{2}(-[A-Z]{2})?$/)
  .use(middleware.switchLocale())
  .as('locale.switch')

// `:id` is the role's name, shaped like every role name.
router
  .resource('/roles', controllers.auth.Roles)
  .only(['index', 'create', 'store', 'update', 'destroy'])
  .where('id', /^[a-z][a-z0-9_]*$/)
  .use('*', middleware.auth())
  .as('roles')
