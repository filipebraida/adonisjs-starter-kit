import { ArrowDown, ArrowUp } from 'lucide-react'

import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@workspace/ui/components/card'
import { cn } from '@workspace/ui/lib/utils'

import { useTranslation } from '#core/ui/hooks/use_translation'
import type { GoodWhen } from '#analytics/enums/metric'
import { Sparkline } from '#analytics/ui/components/sparkline'

interface KpiCardProps {
  label: string
  value: string
  change: number
  /** The arrow follows the number; whether that is good is the metric's to say. */
  goodWhen: GoodWhen
  data: readonly number[]
}

export function KpiCard({ label, value, change, goodWhen, data }: KpiCardProps) {
  const { t } = useTranslation()
  const Arrow = change > 0 ? ArrowUp : ArrowDown
  const outcome =
    change === 0 ? 'same' : change > 0 === (goodWhen === 'up') ? 'improved' : 'worsened'

  return (
    <Card>
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-3xl font-semibold tabular-nums">{value}</CardTitle>
      </CardHeader>
      <CardFooter className="flex items-center justify-between gap-2">
        <span
          className={cn(
            'text-xs font-medium tabular-nums',
            outcome === 'improved' && 'text-success-foreground',
            outcome === 'worsened' && 'text-destructive',
            outcome === 'same' && 'text-muted-foreground'
          )}
        >
          <span className="flex items-center gap-1">
            {change !== 0 && <Arrow className="size-3" />}
            {change > 0 && '+'}
            {change}%
          </span>
          {t(`analytics.dashboard.outcome.${outcome}`)}
        </span>
        <div className="w-24">
          <Sparkline data={data} height={28} />
        </div>
      </CardFooter>
    </Card>
  )
}
