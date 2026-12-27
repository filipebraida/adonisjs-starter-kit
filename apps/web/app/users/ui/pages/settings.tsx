import { Head } from '@inertiajs/react'
import {
  NotificationPreferences,
  type PreferencesResponse,
} from 'adonis-inertia-notifications/react'
import type { InertiaProps } from '#core/ui/app/types'
import type { Data } from '@generated/data'

import AuthenticatedLayout from '#core/ui/layouts/authenticated'
import Heading from '#core/ui/components/heading'
import { Main } from '#core/ui/components/main'
import { HelpLink } from '#help/ui/components/help/help_link'
import { AppearanceForm } from '#users/ui/components/appearance_form'
import { PasswordSection, ProfileSection } from '#users/ui/components/account_sections'
import { IdentitiesSection } from '#users/ui/components/identities_section'
import { SettingsSection } from '#users/ui/components/settings_section'
import { TokensSection } from '#users/ui/components/tokens_section'
import type { UserIdentityRow } from '#users/queries/list_user_identities'

import { useCan } from '@adonis-agora/authz-react'

import { CAPABILITIES_USERS } from '#users/enums/capability'
import { useTranslation } from '#core/ui/hooks/use_translation'

type PageProps = InertiaProps<{
  can: { changePassword: boolean; manageIdentities: boolean; createToken: boolean }
  profile: Data.Users.User.Variants['forProfile']
  identities: UserIdentityRow[]
  tokens: Data.Users.Token[]
  newToken: { name: string; value: string } | null
  notificationPreferences: PreferencesResponse | null
}>

export default function SettingsPage({
  can,
  profile,
  identities,
  tokens,
  newToken,
  notificationPreferences,
  inbox,
}: PageProps) {
  const { t } = useTranslation()
  const canManageTokens = useCan(CAPABILITIES_USERS.tokensViewList)

  return (
    <AuthenticatedLayout breadcrumbs={[{ label: t('users.layout.title') }]}>
      <Head title={t('users.layout.title')} />
      <Main size="column">
        <Heading title={t('users.layout.title')} description={t('users.layout.description')} />

        <SettingsSection
          title={t('users.profile.title')}
          help={<HelpLink anchor="users.settings_profile" />}
          description={t('users.profile.description')}
        >
          <ProfileSection user={profile} />
        </SettingsSection>

        <SettingsSection
          title={t('users.password.title')}
          help={<HelpLink anchor="users.settings_password" />}
          description={t('users.password.description')}
        >
          <PasswordSection user={profile} canChange={can.changePassword} />
        </SettingsSection>

        <SettingsSection
          title={t('users.identities.title')}
          help={<HelpLink anchor="users.settings_identities" />}
          description={t('users.identities.description')}
        >
          <IdentitiesSection
            identities={identities}
            hasPassword={profile.hasPassword}
            canChange={can.manageIdentities}
          />
        </SettingsSection>

        <SettingsSection
          title={t('users.appearance.title')}
          help={<HelpLink anchor="users.settings_appearance" />}
          description={t('users.appearance.description')}
          last={!canManageTokens && !inbox?.preferences}
        >
          <AppearanceForm />
        </SettingsSection>

        {inbox?.preferences && (
          <SettingsSection
            title={t('users.notification_preferences.title')}
            help={<HelpLink anchor="users.settings_notifications" />}
            description={t('users.notification_preferences.description')}
            last={!canManageTokens}
          >
            <NotificationPreferences initial={notificationPreferences} />
          </SettingsSection>
        )}

        {canManageTokens && (
          <SettingsSection
            title={t('users.tokens.title')}
            help={<HelpLink anchor="users.settings_tokens" />}
            description={t('users.tokens.description')}
            last
          >
            <TokensSection tokens={tokens} newToken={newToken} canCreate={can.createToken} />
          </SettingsSection>
        )}
      </Main>
    </AuthenticatedLayout>
  )
}
