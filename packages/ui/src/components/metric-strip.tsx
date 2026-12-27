import * as React from "react";

import { Card, CardContent } from "@workspace/ui/components/card";

/**
 * Up to four numbers that are read together, on one surface. A number with an
 * action or an intent of its own is a `Card`, not a piece of the strip.
 */
function MetricStrip({
  children,
  ...props
}: Omit<React.ComponentProps<typeof Card>, "size">) {
  return (
    <Card data-slot="metric-strip" {...props}>
      <CardContent className="@container">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-5 @3xl:grid-cols-4 @3xl:gap-x-6">
          {children}
        </dl>
      </CardContent>
    </Card>
  );
}

function Metric({
  label,
  value,
  detail,
  children,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  /** What the number did, beside it: a word goes with the colour. */
  detail?: React.ReactNode;
  /** Under the number: a trend line. */
  children?: React.ReactNode;
}) {
  return (
    <div
      data-slot="metric"
      className="min-w-0 @3xl:border-l @3xl:pl-6 @3xl:first:border-l-0 @3xl:first:pl-0"
    >
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="mt-1">
        <span className="flex flex-wrap items-baseline gap-x-2.5">
          <span className="text-2xl font-semibold tracking-tight tabular-nums">
            {value}
          </span>
          {detail}
        </span>
        {children}
      </dd>
    </div>
  );
}

export { Metric, MetricStrip };
