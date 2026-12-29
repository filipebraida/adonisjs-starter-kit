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

/** No layer is animated, as in a product that turns animations off: it is gone at once. */
export function withoutAnimations() {
  const style = document.createElement("style");
  style.textContent = "* { animation: none !important; }";
  document.head.append(style);
  return () => style.remove();
}

/**
 * Does to the open page-modal what a second click on its button and an Enter
 * would, the moment it closes: in that very task, and again in the next one,
 * when the form is already free to send. It waits for no frame and no focus: a
 * close that lets go of the keyboard late is what it is for. `acted` says that
 * the modal was still on screen both times.
 */
export function actOnExit() {
  const dialog = document.querySelector<HTMLDialogElement>(".im-dialog")!;
  const submit = dialog.querySelector("[type=submit]")!;
  const onScreen: boolean[] = [];

  const act = () => {
    onScreen.push(dialog.open);
    const { left, top, width, height } = submit.getBoundingClientRect();
    document
      .elementFromPoint(left + width / 2, top + height / 2)
      ?.dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true }),
      );
    const focused = document.activeElement;
    if (focused instanceof HTMLButtonElement) focused.click();
    else focused?.closest("form")?.requestSubmit();
  };
  new MutationObserver((_, observer) => {
    observer.disconnect();
    act();
    // Due before the timer that takes the modal away, however busy the page is.
    setTimeout(act);
  }).observe(dialog, { attributeFilter: ["data-leaving"] });

  return {
    acted: () => waitFor(() => expect(onScreen).toEqual([true, true])),
  };
}
