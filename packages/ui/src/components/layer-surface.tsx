import * as React from "react";
import { Slot } from "radix-ui";

/**
 * The box of a Radix dialog or sheet, given to its `Content` through `asChild`.
 * Radix keeps it on screen until its exit animation ends: by then it was
 * closed, and it takes no click, no key and no focus.
 */
function LayerSurface({
  asChild = false,
  inert,
  onFocus,
  ...props
}: React.ComponentProps<"div"> & {
  asChild?: boolean;
  "data-state"?: "open" | "closed";
}) {
  const Comp = asChild ? Slot.Root : "div";
  const closing = props["data-state"] === "closed";
  const lastFocusedRef = React.useRef<HTMLElement | null>(null);

  // Opened again before it was gone, Radix does not run its opening focus, and
  // `inert` had already taken the focus out.
  React.useEffect(() => {
    if (!closing && document.activeElement === document.body) {
      lastFocusedRef.current?.focus();
    }
  }, [closing]);

  return (
    <>
      {/* A click goes through what is inert, and a sheet outlives its overlay: this keeps it from
          what is behind. It comes before the box, so a layer opened over it stays on top. */}
      {closing && <div className="pointer-events-auto fixed inset-0 z-50" />}
      <Comp
        {...props}
        inert={closing || inert}
        onFocus={(event) => {
          lastFocusedRef.current = event.target;
          onFocus?.(event);
        }}
      />
    </>
  );
}

export { LayerSurface };
