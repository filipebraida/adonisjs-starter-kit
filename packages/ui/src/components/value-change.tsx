import { ArrowRight } from "lucide-react";

import { cn } from "@workspace/ui/lib/utils";

/**
 * One field's change, as a record of what happened: the field, the old value
 * struck out, the new one. A value that did not exist before shows only the
 * new one; one that was cleared shows `emptyLabel`. A long value wraps, up to
 * three lines; `full` shows it whole.
 */
function ValueChange({
  field,
  from,
  to,
  emptyLabel = "empty",
  full = false,
  className,
}: {
  field: string;
  from: string | null;
  to: string | null;
  emptyLabel?: string;
  full?: boolean;
  className?: string;
}) {
  return (
    <div
      data-slot="value-change"
      className={cn(
        "flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-xs",
        className,
      )}
    >
      <span className="shrink-0 text-muted-foreground">{field}</span>
      {from !== null && (
        <del
          className={cn(
            "wrap-anywhere rounded-sm bg-destructive-subtle px-1.5 py-0.5 font-mono text-destructive",
            !full && "line-clamp-3",
          )}
        >
          {from}
        </del>
      )}
      <ArrowRight
        className="size-3 shrink-0 text-muted-foreground"
        aria-hidden
      />
      <ins
        className={cn(
          "wrap-anywhere rounded-sm bg-success-subtle px-1.5 py-0.5 font-mono text-success-foreground no-underline",
          !full && "line-clamp-3",
        )}
      >
        {to ?? emptyLabel}
      </ins>
    </div>
  );
}

export { ValueChange };
