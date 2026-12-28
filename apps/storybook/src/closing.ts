import { router } from "@inertiajs/react";
import { expect, fn, waitFor } from "storybook/test";

type User = { click: (element: Element) => Promise<void> };

/** One call per visit the page tries to make, a submit included, before any answer. */
export const visited = fn();

/** Counts the visits while the story runs. Its return undoes it, for a `beforeEach`. */
export function countVisits() {
  visited.mockClear();
  return router.on("before", () => visited());
}

/**
 * Stops the exit of the open dialog, alert dialog or sheet at its first frame,
 * where a person who acts at once would meet it. `held` waits for that and for
 * its overlay to be gone, which may come sooner; `end` lets it finish.
 */
export function holdExit(
  layer = document.querySelector<HTMLElement>(
    '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]',
  )!,
) {
  let exit: Animation[] = [];
  const observer = new MutationObserver(() => {
    if (layer.dataset.state !== "closed") return;
    observer.disconnect();
    exit = layer.getAnimations();
    for (const animation of exit) animation.pause();
  });
  observer.observe(layer, { attributeFilter: ["data-state"] });

  return {
    layer,
    async held() {
      await waitFor(() => expect(exit.length).toBeGreaterThan(0));
      await waitFor(() =>
        expect(
          document.querySelector(
            '[data-slot$="-overlay"][data-state="closed"]',
          ),
        ).toBeNull(),
      );
      await expect(layer).toBeInTheDocument();
      await waitFor(() =>
        expect(layer).not.toContainElement(
          document.activeElement as HTMLElement,
        ),
      );
    },
    async end() {
      for (const animation of exit) animation.finish();
      await waitFor(() => expect(layer).not.toBeInTheDocument());
    },
  };
}

/** Clicks whatever is at the middle of where `box` was, as a mouse does. */
export async function clickAt(userEvent: User, box: DOMRect) {
  const { left, top, width, height } = box;
  await userEvent.click(
    document.elementFromPoint(left + width / 2, top + height / 2)!,
  );
}

/** No layer is animated, as it may be for who asks for less motion: it is gone at once. */
export function withoutAnimations() {
  const style = document.createElement("style");
  style.textContent = "* { animation: none !important; }";
  document.head.append(style);
  return () => style.remove();
}
