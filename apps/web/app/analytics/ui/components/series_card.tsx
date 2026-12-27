import { Area, AreaChart, CartesianGrid, XAxis } from 'recharts'

import { Card, CardDescription, CardHeader, CardTitle } from '@workspace/ui/components/card'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@workspace/ui/components/chart'

import { useTranslation } from '#core/ui/hooks/use_translation'
import { formatDate } from '#core/ui/format/date'
import type { Period } from '#analytics/enums/period'

interface SeriesCardProps {
  title: string
  description: string
  period: Period
  points: { date: string; value: number }[]
  format: (value: number) => string
}

/** A metric day by day: days on the axis, or the months when the period spans several. */
export function SeriesCard({ title, description, period, points, format }: SeriesCardProps) {
  const { language } = useTranslation()
  const config = { value: { label: title, color: 'var(--chart-1)' } } satisfies ChartConfig
  const byMonth = period === '90d'
  // The dates are days, not instants: read in UTC so none moves to the day before.
  const date = (value: string, options: Intl.DateTimeFormatOptions) =>
    formatDate(value, language, { timeZone: 'UTC', ...options })

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <div className="px-4 pb-4">
        <ChartContainer config={config} className="h-51 w-full">
          <AreaChart
            accessibilityLayer
            data={points}
            margin={{ top: 8, right: 8, bottom: 0, left: 8 }}
          >
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="date"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              interval="preserveStartEnd"
              minTickGap={40}
              ticks={
                byMonth
                  ? points.filter((point) => point.date.endsWith('-01')).map((point) => point.date)
                  : undefined
              }
              tickFormatter={(value: string) =>
                date(value, byMonth ? { month: 'short' } : { day: 'numeric', month: 'short' })
              }
            />
            <ChartTooltip
              cursor={false}
              content={
                <ChartTooltipContent
                  labelFormatter={(_, payload) =>
                    date(String(payload[0]?.payload.date), { dateStyle: 'medium' })
                  }
                  formatter={(value) => format(Number(value))}
                />
              }
            />
            <Area
              dataKey="value"
              type="natural"
              stroke="var(--color-value)"
              strokeWidth={2}
              fill="var(--color-value)"
              fillOpacity={0.35}
              isAnimationActive={false}
            />
          </AreaChart>
        </ChartContainer>
      </div>
    </Card>
  )
}
