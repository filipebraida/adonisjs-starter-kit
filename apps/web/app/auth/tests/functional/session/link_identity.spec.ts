import emitter from '@adonisjs/core/services/emitter'
import hash from '@adonisjs/core/services/hash'
import testUtils from '@adonisjs/core/services/test_utils'
import { signedUrlFor } from '@adonisjs/core/services/url_builder'
import limiter from '@adonisjs/limiter/services/main'
import type { SessionData } from '@adonisjs/session/types'
import type { ApiClient } from '@japa/api-client'
import { test } from '@japa/runner'
import sinon from 'sinon'

import { UserFactory } from '#auth/database/factories/user'
import { AUDIT_EVENTS } from '#auth/enums/audit_event'
import User from '#auth/models/user'
import UserIdentity from '#auth/models/user_identity'
import { sessionIdentity } from '#auth/services/session_user_provider'
import SendIdentityLinkWorkflow, {
  IDENTITY_LINK_PURPOSE,
} from '#auth/workflows/send_identity_link_workflow'
import { issueResetToken } from '#tests/helpers/reset_token'
import { providerAnswers } from '#tests/helpers/social'

const PASSWORD = 'their-password-1'

/** Comes back from the provider with the e-mail of the account: what it returns is that browser's session. */
async function comeBackAs(client: ApiClient, user: User, id = `google-of-${user.id}`) {
  providerAnswers({ user: { id, email: user.email.toUpperCase() } })
  const response = await client.get('/google/callback').redirects(0)
  return response.session()
}

const finish = (client: ApiClient, session: SessionData, body: object = {}) =>
  client.post('/link-account').withSession(session).withCsrfToken().redirects(0).json(body)

const mailedLink = (nonce: string, purpose = IDENTITY_LINK_PURPOSE) =>
  signedUrlFor('social.link.mail.show', { nonce }, { expiresIn: '30 mins', purpose })

test.group('An identity whose e-mail already has an account', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.teardown(() => {
    sinon.restore()
  })

  test('opens nothing by itself, and asks for the password', async ({ client, assert }) => {
    using _events = emitter.fake(['user:access_changed'])
    const user = await UserFactory.merge({ password: PASSWORD }).create()
    const session = await comeBackAs(client, user)

    assert.isUndefined(session.auth_web)
    assert.isEmpty(await user.related('identities').query())
    const page = await client.get('/link-account').withSession(session).withInertia()
    page.assertInertiaComponent('auth/link_identity')
    page.assertInertiaPropsContains({ provider: 'google', email: user.email, proof: 'password' })

    const wrong = await finish(client, session, { currentPassword: 'a-guess' })
    assert.isUndefined(wrong.session().auth_web)
    assert.property(wrong.flashMessage('inputErrorsBag'), 'currentPassword')
    const missing = await finish(client, session)
    assert.isUndefined(missing.session().auth_web)
    assert.isEmpty(await user.related('identities').query())

    const right = await finish(client, session, { currentPassword: PASSWORD })
    assert.equal(right.session().auth_web, sessionIdentity(user))
    assert.isUndefined(right.session().identity_link)
    const [linked] = await user.related('identities').query()
    assert.equal(linked.providerUserId, `google-of-${user.id}`)

    // The password is left as it was.
    const persisted = await User.findOrFail(user.id)
    assert.isTrue(await hash.verify(persisted.password!, PASSWORD))
    const audit = await user.audits().where('event', AUDIT_EVENTS.IDENTITY_LINKED).firstOrFail()
    assert.deepEqual(audit.newValues, { provider: 'google' })
    assert.notInclude(JSON.stringify(audit), `google-of-${user.id}`)
  })

  test('without a password, only the mailed link confirms it, in the browser that asked', async ({
    db,
    client,
    assert,
  }) => {
    using _events = emitter.fake(['user:access_changed'])
    const dispatch = sinon.stub(SendIdentityLinkWorkflow, 'dispatch')
    const user = await UserFactory.merge({ password: null }).create()
    const session = await comeBackAs(client, user)
    const page = await client.get('/link-account').withSession(session).withInertia()
    page.assertInertiaPropsContains({ proof: 'mail', mailConfirmed: false })

    // Asking to finish is not a confirmation.
    const early = await finish(client, session)
    assert.isUndefined(early.session().auth_web)
    assert.isEmpty(await user.related('identities').query())

    await client.post('/link-account/mail').withSession(session).withCsrfToken().redirects(0)
    sinon.assert.calledOnceWithMatch(dispatch, { userId: user.id })
    const { nonce } = session.identity_link
    sinon.assert.calledWithMatch(dispatch, { nonce })
    const link = mailedLink(nonce)

    // The owner of the mailbox, tricked into opening a link someone else asked for.
    const elsewhere = await client.get(link).redirects(0)
    assert.equal(elsewhere.header('location'), '/login')
    assert.isUndefined(elsewhere.session().identity_link)
    assert.equal(elsewhere.header('referrer-policy'), 'no-referrer')
    // The nonce without the signature, or signed for another purpose.
    for (const forged of [`/link-account/mail/${nonce}`, mailedLink(nonce, 'reset')]) {
      const refused = await client.get(forged).withSession(session).redirects(0)
      assert.isFalse(refused.session().identity_link.mailConfirmed)
    }

    const opened = await client.get(link).withSession(session).redirects(0)
    assert.equal(opened.header('location'), '/link-account')
    assert.isEmpty(await user.related('identities').query())
    const done = await finish(client, opened.session())
    assert.equal(done.session().auth_web, sessionIdentity(user))
    await db.assertHas('user_identities', { user_id: user.id }, 1)
  })

  test('an invited account is not accepted by the e-mail alone, and keeps its invitation', async ({
    client,
    assert,
  }) => {
    const invited = await UserFactory.merge({ password: null, fullName: null }).create()
    const { token } = await issueResetToken(invited, { days: 7 })

    const session = await comeBackAs(client, invited)

    assert.isUndefined(session.auth_web)
    assert.isEmpty(await invited.related('identities').query())
    const persisted = await User.findOrFail(invited.id)
    assert.isNull(persisted.fullName)
    const invitation = await client.get(`/reset-password/${token}`).withInertia()
    invitation.assertInertiaComponent('auth/reset_password')
  })

  test('a confirmation is worth nothing once expired, or once the access changed', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.merge({ password: PASSWORD }).create()
    const session = await comeBackAs(client, user)
    const refused = async (held: SessionData) => {
      const response = await finish(client, held, { currentPassword: PASSWORD })
      assert.equal(response.header('location'), '/login')
      response.assertFlashMessage('error', 'This request is no longer valid. Start again.')
      assert.isUndefined(response.session().auth_web)
      assert.isEmpty(await user.related('identities').query())
    }

    const expired = { ...session.identity_link, expiresAt: Date.now() - 1 }
    await refused({ ...session, identity_link: expired })
    await refused({})

    const reloaded = await User.findOrFail(user.id)
    await reloaded.endSessions()
    await refused(session)
  })

  test('a copy of the session does not link again what was unlinked', async ({
    client,
    assert,
  }) => {
    using _events = emitter.fake(['user:access_changed'])
    const user = await UserFactory.merge({ password: PASSWORD }).create()
    const copy = await comeBackAs(client, user)
    const done = await finish(client, copy, { currentPassword: PASSWORD })
    await client
      .delete('/settings/identities/google')
      .withSession(done.session())
      .withCsrfToken()
      .redirects(0)
      .json({ currentPassword: PASSWORD })

    await finish(client, copy, { currentPassword: PASSWORD })

    assert.isEmpty(await user.related('identities').query())
  })

  test('an identity of someone else is refused, and stays theirs', async ({ client, assert }) => {
    const owner = await UserFactory.create()
    const user = await UserFactory.merge({ password: PASSWORD }).create()
    const session = await comeBackAs(client, user, 'contested')
    await owner.related('identities').create({ provider: 'google', providerUserId: 'contested' })

    const response = await finish(client, session, { currentPassword: PASSWORD })

    response.assertFlashMessage('error', "This account already opens someone else's here.")
    assert.isUndefined(response.session().auth_web)
    const identity = await UserIdentity.findByOrFail('providerUserId', 'contested')
    assert.equal(identity.userId, owner.id)
  })

  test('the page alone, with nothing to confirm, sends to the sign in', async ({
    client,
    assert,
  }) => {
    const response = await client.get('/link-account').redirects(0)

    assert.equal(response.header('location'), '/login')
  })
})
