import { ArrowDown, ArrowUp } from 'lucide-react'

import { Metric } from '@workspace/ui/components/metric-strip'
import { cn } from '@workspace/ui/lib/utils'

import { useTranslation } from '#core/ui/hooks/use_translation'
import type { GoodWhen } from '#analytics/enums/metric'
import { Sparkline } from '#analytics/ui/components/sparkline'

interface KpiProps {
  label: string
  value: string
  change: number
  /** The arrow follows the number; whether that is good is the metric's to say. */
  goodWhen: GoodWhen
  data: readonly number[]
}

/** One metric of the dashboard, inside a `MetricStrip`. */
export function Kpi({ label, value, change, goodWhen, data }: KpiProps) {
  const { t } = useTranslation()
  const Arrow = change > 0 ? ArrowUp : ArrowDown
  const outcome =
    change === 0 ? 'same' : change > 0 === (goodWhen === 'up') ? 'improved' : 'worsened'

  return (
    <Metric
      label={label}
      value={value}
      detail={
        <span
          className={cn(
            'inline-flex items-center gap-1 text-xs font-medium tabular-nums',
            outcome === 'improved' && 'text-success-foreground',
            outcome === 'worsened' && 'text-destructive',
            outcome === 'same' && 'text-muted-foreground'
          )}
        >
          {change !== 0 && <Arrow className="size-3" />}
          {change > 0 && '+'}
          {change}% {t(`analytics.dashboard.outcome.${outcome}`)}
        </span>
      }
    >
      <div className="mt-3">
        <Sparkline data={data} height={28} />
      </div>
    </Metric>
  )
}
