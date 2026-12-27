import { Head, router } from '@inertiajs/react'

import { Segmented } from '@workspace/ui/components/segmented'

import { urlFor } from '~/app/client'

import AuthenticatedLayout from '#core/ui/layouts/authenticated'
import Heading from '#core/ui/components/heading'
import { Main } from '#core/ui/components/main'
import { useTranslation } from '#core/ui/hooks/use_translation'
import { formatCurrency, formatNumber, formatPercent } from '#core/ui/format/number'

import { KpiCard } from '#analytics/ui/components/kpi_card'
import { SeriesCard } from '#analytics/ui/components/series_card'

import type { InertiaProps } from '#core/ui/app/types'
import { PERIODS, type Period } from '#analytics/enums/period'
import type { RevenueMetrics } from '#analytics/queries/get_revenue_metrics'
import type { SubscriptionMetrics } from '#analytics/queries/get_subscription_metrics'
import type { UserMetrics } from '#analytics/queries/get_user_metrics'

type PageProps = InertiaProps<{
  period: Period
  revenue: RevenueMetrics
  users: UserMetrics
  subscriptions: SubscriptionMetrics
}>

type Format = 'currency' | 'number' | 'percent'

function formatValue(value: number, format: Format, locale: string): string {
  if (format === 'currency') {
    return formatCurrency(value, locale, 'USD', { maximumFractionDigits: 0 })
  }
  if (format === 'percent') {
    return formatPercent(value, locale)
  }
  return formatNumber(value, locale)
}

export default function Page({ period, revenue, users, subscriptions }: PageProps) {
  const { t, language } = useTranslation()

  const setPeriod = (next: Period) => {
    if (next === period) return
    router.get(
      urlFor('dashboard.show'),
      { period: next },
      {
        preserveState: true,
        preserveScroll: true,
        only: ['period', 'revenue', 'users', 'subscriptions'],
      }
    )
  }

  const currency = (v: number) => formatValue(v, 'currency', language)
  const number = (v: number) => formatValue(v, 'number', language)

  return (
    <AuthenticatedLayout breadcrumbs={[{ label: t('analytics.dashboard.breadcrumb') }]}>
      <Head title={t('analytics.dashboard.breadcrumb')} />
      <Main>
        <Heading
          title={t('analytics.dashboard.title')}
          description={t('analytics.dashboard.welcome')}
        >
          <Segmented
            label={t('analytics.dashboard.period.label')}
            options={PERIODS.map((value) => ({
              value,
              label: t(`analytics.dashboard.period.${value}`),
            }))}
            value={period}
            onValueChange={setPeriod}
          />
        </Heading>
        <div className="flex flex-1 flex-col gap-6 pt-4">
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              label={t('analytics.dashboard.kpi.revenue')}
              value={formatValue(revenue.revenue.value, revenue.revenue.format, language)}
              change={revenue.revenue.change}
              goodWhen={revenue.revenue.goodWhen}
              data={revenue.revenue.trend}
            />
            <KpiCard
              label={t('analytics.dashboard.kpi.activeUsers')}
              value={formatValue(users.activeUsers.value, users.activeUsers.format, language)}
              change={users.activeUsers.change}
              goodWhen={users.activeUsers.goodWhen}
              data={users.activeUsers.trend}
            />
            <KpiCard
              label={t('analytics.dashboard.kpi.subscriptions')}
              value={formatValue(
                subscriptions.subscriptions.value,
                subscriptions.subscriptions.format,
                language
              )}
              change={subscriptions.subscriptions.change}
              goodWhen={subscriptions.subscriptions.goodWhen}
              data={subscriptions.subscriptions.trend}
            />
            <KpiCard
              label={t('analytics.dashboard.kpi.churn')}
              value={formatValue(subscriptions.churn.value, subscriptions.churn.format, language)}
              change={subscriptions.churn.change}
              goodWhen={subscriptions.churn.goodWhen}
              data={subscriptions.churn.trend}
            />
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <SeriesCard
              title={t('analytics.dashboard.chart.revenueTitle')}
              description={t('analytics.dashboard.chart.revenueDescription')}
              period={period}
              points={revenue.chart}
              format={currency}
            />
            <SeriesCard
              title={t('analytics.dashboard.chart.signupsTitle')}
              description={t('analytics.dashboard.chart.signupsDescription')}
              period={period}
              points={users.signupsChart}
              format={number}
            />
          </section>
        </div>
      </Main>
    </AuthenticatedLayout>
  )
}
