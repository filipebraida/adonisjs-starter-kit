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
  const surfaceRef = React.useRef<HTMLElement>(null);
  const lastFocusedRef = React.useRef<HTMLElement | null>(null);

  // `inert` takes the focus out only at the next frame: until then an Enter would still send a form already accepted.
  React.useLayoutEffect(() => {
    const focused = document.activeElement;
    if (
      closing &&
      focused instanceof HTMLElement &&
      surfaceRef.current?.contains(focused)
    )
      focused.blur();
  }, [closing]);
  // Opened again before it was gone, Radix does not run its opening focus, and
  // `inert` had already taken the focus out.
  React.useEffect(() => {
    if (!closing && document.activeElement === document.body) {
      lastFocusedRef.current?.focus();
    }
  }, [closing]);

  return (
    <>
      {/* A click goes through what is inert, and there may be no overlay (`modal={false}`): this keeps it from
          what is behind. It comes before the box, so a layer opened over it stays on top. */}
      {closing && <div className="pointer-events-auto fixed inset-0 z-50" />}
      <Slot.Root ref={surfaceRef}>
        <Comp
          {...props}
          inert={closing || inert}
          onFocus={(event) => {
            // React also reports the focus of a layer opened from inside this one.
            if (event.currentTarget.contains(event.target))
              lastFocusedRef.current = event.target;
            onFocus?.(event);
          }}
        />
      </Slot.Root>
    </>
  );
}

export { LayerSurface };
