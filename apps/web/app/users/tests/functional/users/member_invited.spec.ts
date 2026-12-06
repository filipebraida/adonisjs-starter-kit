import { assertRunStatus, createTestEngine } from '@adonis-agora/durable/testing'
import logger from '@adonisjs/core/services/logger'
import mail from '@adonisjs/mail/services/main'
import router from '@adonisjs/core/services/router'
import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'
import { InboxMessage } from 'adonis-inertia-notifications'
import inbox from 'adonis-inertia-notifications/services/main'
import { DateTime } from 'luxon'
import sinon from 'sinon'

import { UserFactory } from '#auth/database/factories/user'
import { ROLES } from '#auth/enums/role'
import type User from '#auth/models/user'
import { marker, taggedEmail } from '#tests/helpers/marker'
import { withRole } from '#tests/helpers/rbac'
import MemberInvitedMail from '#users/mails/member_invited_mail'
import MemberInvitedNotification from '#users/notifications/member_invited_notification'
import NotifyMemberInvitedWorkflow, {
  type NotifyMemberInvitedInput,
} from '#users/workflows/notify_member_invited_workflow'

function engine() {
  const t = createTestEngine()
  const { name, version } = NotifyMemberInvitedWorkflow.workflow
  t.engine.register(name, version, (ctx, input) =>
    new NotifyMemberInvitedWorkflow().run(ctx, input as NotifyMemberInvitedInput)
  )
  return { t, name }
}

const targetOf = (user: User) => ({ type: 'users', id: String(user.id), tenantId: null })

/** An admin to tell, someone invited and the admin who invited them. */
async function invitation() {
  const admin = await UserFactory.merge({ fullName: 'Admin' }).create()
  await withRole(admin, ROLES.ADMIN)
  const inviter = await UserFactory.create()
  const member = await UserFactory.merge({ fullName: 'Carla' }).create()
  return { admin, input: { userId: member.id, invitedById: inviter.id } }
}

test.group('Member invited notification', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())
  // The same retries without their waits: a mail that keeps failing would take 15 s of backoff.
  group.each.setup(() => {
    const retries = sinon.stub(NotifyMemberInvitedWorkflow, 'mailRetries').value({ retries: 5 })
    return () => retries.restore()
  })

  test('three invitations reach an admin as one row, "Ana and 2 others", unread and on top', async ({
    client,
    assert,
  }) => {
    using mails = mail.fake()
    // The message links the users list by route name; only the HTTP server commits them.
    router.commit()
    const admin = await UserFactory.merge({ fullName: 'Admin' }).create()
    await withRole(admin, ROLES.ADMIN)
    const member = await UserFactory.create()
    const inviter = await UserFactory.create()
    await withRole(inviter, ROLES.ADMIN)
    const joined = await Promise.all(
      ['Carla', 'Bruno', 'Ana'].map((fullName) => UserFactory.merge({ fullName }).create())
    )
    const { t, name } = engine()

    await t.run(name, { userId: joined[0].id, invitedById: inviter.id }, 'run-1')
    await t.run(name, { userId: joined[1].id, invitedById: inviter.id }, 'run-2')
    // Read in between: the next invitation brings it back unread, above this one.
    const first = await admin.inbox().where('group_key', 'team:invitations').firstOrFail()
    first.merge({ readAt: DateTime.now(), seenAt: DateTime.now() })
    await first.save()
    const other = (await inbox.store(
      { type: 'users', id: String(admin.id), tenantId: null },
      InboxMessage.make('Unrelated').type('test')
    ))!
    await t.run(name, { userId: joined[2].id, invitedById: inviter.id }, 'run-3')

    await assertRunStatus(t.store, 'run-3', 'completed')
    const rows = await admin.inbox().where('group_key', 'team:invitations')
    assert.lengthOf(rows, 1)
    type Row = {
      id: string
      title: string
      actors: { name: string }[]
    }
    const read = async (user: User, locale: string) => {
      const response = await client
        .get('/_notifications')
        .loginAs(user)
        .header('X-User-Language', locale)
        .accept('json')
      return response.body().items as Row[]
    }
    const en = await read(admin, 'en')
    assert.equal(en[0].id, rows[0].id)
    assert.isTrue(en[0].id > other.id)
    assert.containsSubset(en[0], {
      // The names are the actors line's: the title does not repeat them.
      title: 'New invitations to the team',
      group: 'team:invitations',
      readAt: null,
      actorCount: 3,
      total: 3,
    })
    assert.deepEqual(
      en[0].actors.map((actor) => actor.name),
      ['Ana', 'Bruno', 'Carla']
    )
    const pt = await read(admin, 'pt')
    assert.equal(pt[0].title, 'Novos convites para a equipe')
    // Only administrators hear of it, and not the one who sent the invitations.
    assert.lengthOf(await member.inbox(), 0)
    assert.lengthOf(await inviter.inbox(), 0)
    // By mail too, one per invitation.
    mails.mails.assertSentCount(MemberInvitedMail, 3)
  })

  test('the person invited, an admin, is not told of their own invitation', async ({ assert }) => {
    using mails = mail.fake()
    router.commit()
    const inviter = await UserFactory.create()
    const newcomer = await UserFactory.create()
    await withRole(newcomer, ROLES.ADMIN)
    const { t, name } = engine()

    await t.run(name, { userId: newcomer.id, invitedById: inviter.id }, 'run-1')

    await assertRunStatus(t.store, 'run-1', 'completed')
    assert.lengthOf(await newcomer.inbox(), 0)
    mails.mails.assertNoneSent()
  })

  // Fails if a nameless invitee (an invitation sets only the e-mail) shows as nothing.
  // Fails if the notice goes by role name: a manager may open the users list it links to.
  test('whoever may open the users list is told, whatever their role; a role without it is not', async ({
    assert,
  }) => {
    using mails = mail.fake()
    router.commit()
    const { admin, input } = await invitation()
    const manager = await UserFactory.create()
    await withRole(manager, ROLES.MANAGER)
    const plain = await UserFactory.create()
    await withRole(plain, ROLES.USER)
    const { t, name } = engine()

    await t.run(name, input, 'run-1')

    await assertRunStatus(t.store, 'run-1', 'completed')
    assert.lengthOf(await admin.inbox().where('group_key', 'team:invitations'), 1)
    assert.lengthOf(await manager.inbox().where('group_key', 'team:invitations'), 1)
    assert.lengthOf(await plain.inbox(), 0)
    mails.mails.assertSentCount(MemberInvitedMail, 2)
    mails.mails.assertNotSent(MemberInvitedMail, (sent) => sent.message.hasTo(plain.email))
  })

  test('an invitee without a name is shown by e-mail, as the kit shows nameless users', async ({
    client,
    assert,
  }) => {
    using mails = mail.fake()
    router.commit()
    const admin = await UserFactory.merge({ fullName: 'Admin' }).create()
    await withRole(admin, ROLES.ADMIN)
    const inviter = await UserFactory.create()
    const email = taggedEmail(marker('nameless'))
    const invitee = await UserFactory.merge({ fullName: null, email }).create()
    const { t, name } = engine()

    await t.run(name, { userId: invitee.id, invitedById: inviter.id }, 'run-1')

    await assertRunStatus(t.store, 'run-1', 'completed')
    // One invitee: no actors line, so the title names them.
    const title = async (locale: string) => {
      const response = await client
        .get('/_notifications')
        .loginAs(admin)
        .header('X-User-Language', locale)
        .accept('json')
      return response.body().items[0].title as string
    }
    assert.equal(await title('en'), `Invited to the team: ${email}`)
    assert.equal(await title('pt'), `Convite para a equipe: ${email}`)
    mails.mails.assertSent(MemberInvitedMail, (sent) =>
      sent.message.hasSubject(`Invited to the team: ${email}`)
    )
  })

  test('the notice reaches an admin in the inbox and by mail', async ({ assert }) => {
    using mails = mail.fake()
    router.commit()
    const { admin, input } = await invitation()
    const { t, name } = engine()

    await t.run(name, input, 'run-1')

    await assertRunStatus(t.store, 'run-1', 'completed')
    assert.lengthOf(await admin.inbox().where('group_key', 'team:invitations'), 1)
    mails.mails.assertSent(MemberInvitedMail, (sent) => {
      sent.message.assertTo(admin.email)
      sent.message.assertSubject('Invited to the team: Carla')
      // Named once: the mail channel sets the recipient, the class does not again.
      assert.deepEqual(sent.message.toJSON().message.to, [admin.email])
      return true
    })
  })

  test('the mail is in the admin language', async () => {
    using mails = mail.fake()
    router.commit()
    const { admin, input } = await invitation()
    admin.locale = 'pt'
    await admin.save()
    const { t, name } = engine()

    await t.run(name, input, 'run-1')

    mails.mails.assertSent(MemberInvitedMail, (sent) =>
      sent.message.hasSubject('Convite para a equipe: Carla')
    )
  })

  test('team turned off by mail: the notice is in the inbox and no mail goes out', async ({
    assert,
  }) => {
    using mails = mail.fake()
    router.commit()
    const { admin, input } = await invitation()
    await inbox.setPreferences(targetOf(admin), { preferences: { team: { mail: false } } })
    const { t, name } = engine()

    await t.run(name, input, 'run-1')

    await assertRunStatus(t.store, 'run-1', 'completed')
    assert.lengthOf(await admin.inbox().where('group_key', 'team:invitations'), 1)
    mails.mails.assertNotSent(MemberInvitedMail)
  })

  test('mail switched off as a whole: no mail, the choice per category stays', async ({
    assert,
  }) => {
    using mails = mail.fake()
    router.commit()
    const { admin, input } = await invitation()
    await inbox.setPreferences(targetOf(admin), { channels: { mail: false } })
    const { t, name } = engine()

    await t.run(name, input, 'run-1')

    assert.lengthOf(await admin.inbox().where('group_key', 'team:invitations'), 1)
    mails.mails.assertNotSent(MemberInvitedMail)
  })

  test('team turned off in the app: no inbox item, the mail goes out', async ({ assert }) => {
    using mails = mail.fake()
    router.commit()
    const { admin, input } = await invitation()
    await inbox.setPreferences(targetOf(admin), { preferences: { team: { inbox: false } } })
    const { t, name } = engine()

    await t.run(name, input, 'run-1')

    await assertRunStatus(t.store, 'run-1', 'completed')
    assert.lengthOf(await admin.inbox(), 0)
    mails.mails.assertSent(MemberInvitedMail, (sent) => sent.message.hasTo(admin.email))
  })

  test('while the admin is paused the notice arrives quietly and the mail still goes out', async ({
    assert,
  }) => {
    using mails = mail.fake()
    router.commit()
    const { admin, input } = await invitation()
    await inbox.pause(targetOf(admin), new Date(Date.now() + 60 * 60 * 1000))
    const { t, name } = engine()

    await t.run(name, input, 'run-1')

    const row = await admin.inbox().where('group_key', 'team:invitations').firstOrFail()
    assert.isTrue(row.quiet)
    // Without digests a pause holds only the inbox.
    mails.mails.assertSent(MemberInvitedMail, (sent) => sent.message.hasTo(admin.email))
  })

  test('a mailer that refuses one admin: the mail is retried, the others still go out, nothing fails', async ({
    assert,
  }) => {
    using mails = mail.fake()
    router.commit()
    const { admin, input } = await invitation()
    const other = await UserFactory.merge({ fullName: 'Other admin' }).create()
    await withRole(other, ROLES.ADMIN)
    const attempts: string[] = []
    const send = mails.send.bind(mails)
    mails.send = (async (sent: MemberInvitedMail) => {
      const to = JSON.stringify(sent.message.toJSON().message.to)
      attempts.push(to)
      if (to.includes(admin.email)) throw new Error('550 mailbox unavailable')
      return send(sent)
    }) as typeof mails.send
    const { t, name } = engine()

    await t.run(name, input, 'run-1')

    await assertRunStatus(t.store, 'run-1', 'completed')
    // The refused address was tried again (the mail step retries alone)...
    assert.isAbove(attempts.filter((to) => to.includes(admin.email)).length, 1)
    // ...the in-app notice of both admins is stored once, and the other mail went out once.
    assert.lengthOf(await admin.inbox().where('group_key', 'team:invitations'), 1)
    assert.lengthOf(await other.inbox().where('group_key', 'team:invitations'), 1)
    mails.mails.assertSentCount(MemberInvitedMail, 1)
    mails.mails.assertSent(MemberInvitedMail, (sent) => sent.message.hasTo(other.email))

    // The run completed: starting it again sends nothing more.
    await t.run(name, input, 'run-1')
    mails.mails.assertSentCount(MemberInvitedMail, 1)
    assert.lengthOf(await other.inbox().where('group_key', 'team:invitations'), 1)
  })

  // Fails if the log names neither the admin nor the reason, or carries the admin's address
  // (an SMTP refusal names it in its message, response, `rejected` and envelope).
  test('a mail that keeps failing is logged once, with the admin and the reason, not the address', async ({
    assert,
    cleanup,
  }) => {
    using mails = mail.fake()
    router.commit()
    const { admin, input } = await invitation()
    const other = await UserFactory.merge({ fullName: 'Other admin' }).create()
    await withRole(other, ROLES.ADMIN)
    const refused = Object.assign(
      new Error(`Can't send mail - all recipients were rejected: 550 5.1.1 <${admin.email}>`),
      {
        code: 'EENVELOPE',
        responseCode: 550,
        response: `550 5.1.1 <${admin.email}>: Recipient address rejected`,
        rejected: [admin.email],
        envelope: { from: 'app@example.test', to: [admin.email] },
      }
    )
    const send = mails.send.bind(mails)
    mails.send = (async (sent: MemberInvitedMail) => {
      if (JSON.stringify(sent.message.toJSON().message.to).includes(admin.email)) throw refused
      return send(sent)
    }) as typeof mails.send
    const error = sinon.stub(logger, 'error')
    cleanup(() => error.restore())
    const { t, name } = engine()

    await t.run(name, input, 'run-1')

    await assertRunStatus(t.store, 'run-1', 'completed')
    assert.equal(error.callCount, 1)
    assert.deepEqual(error.firstCall.args[0] as unknown as object, {
      adminId: admin.id,
      userId: input.userId,
      channel: 'mail',
      reason: { name: 'Error', code: 'EENVELOPE', responseCode: 550 },
    })
    assert.notInclude(JSON.stringify(error.firstCall.args), admin.email)
  })

  // Fails if a send that fails before any channel (its own checks threw) fails the step or the
  // other admins' notices, or is logged without its error.
  test('a notice that cannot be prepared for one admin is logged, the others still go out', async ({
    assert,
    cleanup,
  }) => {
    using mails = mail.fake()
    router.commit()
    const { admin, input } = await invitation()
    const other = await UserFactory.merge({ fullName: 'Other admin' }).create()
    await withRole(other, ROLES.ADMIN)
    const broken = new Error('preferences unreadable')
    // The first admin's send throws before any channel runs.
    const stub = sinon.stub(MemberInvitedNotification.prototype, 'shouldSend')
    stub.onFirstCall().rejects(broken)
    stub.resolves(true)
    const error = sinon.stub(logger, 'error')
    cleanup(() => {
      stub.restore()
      error.restore()
    })
    const { t, name } = engine()

    await t.run(name, input, 'run-1')

    await assertRunStatus(t.store, 'run-1', 'completed')
    assert.equal(error.callCount, 1)
    const logged = error.firstCall.args[0] as unknown as { adminId: number }
    assert.include([admin.id, other.id], logged.adminId)
    assert.deepEqual(logged, {
      adminId: logged.adminId,
      userId: input.userId,
      channel: 'inbox',
      reason: { name: 'Error' },
    })
    const told = logged.adminId === admin.id ? other : admin
    assert.lengthOf(await told.inbox().where('group_key', 'team:invitations'), 1)
    mails.mails.assertSent(MemberInvitedMail, (sent) => sent.message.hasTo(told.email))
  })

  test('a mail that fails once goes out on the retry, the inbox item stays one', async ({
    assert,
  }) => {
    using mails = mail.fake()
    router.commit()
    const { admin, input } = await invitation()
    let failures = 1
    const send = mails.send.bind(mails)
    mails.send = (async (sent: MemberInvitedMail) => {
      if (failures-- > 0) throw new Error('connection refused')
      return send(sent)
    }) as typeof mails.send
    const { t, name } = engine()

    await t.run(name, input, 'run-1')

    await assertRunStatus(t.store, 'run-1', 'completed')
    mails.mails.assertSentCount(MemberInvitedMail, 1)
    const rows = await admin.inbox().where('group_key', 'team:invitations')
    assert.lengthOf(rows, 1)
  })

  // A re-run of the notification step (a failure before it completed, a re-run from the
  // workflows console) sends the notice again: the inbox collapses it into the same row.
  test('the notice sent again for the same invitation stays one row with one actor', async ({
    assert,
  }) => {
    using mails = mail.fake()
    router.commit()
    const { admin, input } = await invitation()
    const { t, name } = engine()

    await t.run(name, input, 'run-1')
    await t.run(name, input, 'run-2')

    const rows = await admin.inbox().where('group_key', 'team:invitations')
    assert.lengthOf(rows, 1)
    assert.lengthOf(rows[0].collapsed?.actors ?? [], 1)
    mails.mails.assertSentCount(MemberInvitedMail, 2)
  })
})
