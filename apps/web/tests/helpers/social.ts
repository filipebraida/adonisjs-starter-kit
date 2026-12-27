import { AllyManager } from '@adonisjs/ally'
import type { AllyUserContract, Oauth2AccessToken } from '@adonisjs/ally/types'
import sinon from 'sinon'

type SocialUser = AllyUserContract<Oauth2AccessToken>

interface Answer {
  accessDenied?: boolean
  stateMisMatch?: boolean
  hasError?: boolean
  user?: Partial<SocialUser>
  redirect?: sinon.SinonSpy
}

/**
 * Stands in for every provider: the next callback gets this answer. A user is
 * verified and has an id of its own unless the test says otherwise. Restore
 * with `sinon.restore()`.
 */
export function providerAnswers(answer: Answer) {
  const driver = {
    accessDenied: () => answer.accessDenied ?? false,
    stateMisMatch: () => answer.stateMisMatch ?? false,
    hasError: () => answer.hasError ?? false,
    redirect: answer.redirect ?? sinon.spy(),
    user: async () => ({
      id: `google-${answer.user?.email}`,
      name: 'Someone',
      avatarUrl: null,
      emailVerificationState: 'verified',
      ...answer.user,
    }),
  } as unknown as ReturnType<AllyManager<any>['use']>

  const use = AllyManager.prototype.use as unknown as sinon.SinonStub
  if ('restore' in use) use.returns(driver)
  else sinon.stub(AllyManager.prototype, 'use').returns(driver)
}
