import type { ComponentType } from "react";
import { http, HttpResponse } from "msw";
import { getI18n } from "react-i18next";
import { getNotificationsClient } from "adonis-inertia-notifications/react";
import { expect, fn, waitFor } from "storybook/test";

import { inertiaRoute } from "./inertia_page";

type Method = "post" | "put" | "delete";
type Respond<P> = Parameters<typeof inertiaRoute<P>>[2];
type Msw = { use: (...handlers: ReturnType<typeof inertiaRoute>[]) => void };

/** A number is that status and no page. */
export type Answer = "accepted" | "refused" | "no answer" | number;

/** One call per request that reached the server. */
export const sent = fn();
/** Answers the request in flight: until then, the form is sending. */
export let answer: (answer: Answer) => void;
/** One call per error toast raised, with its title, an open one raised again included. */
export const toasted = fn();

/** Long enough for a toast on its way, or a request sent again by itself, to show up. */
export const aWhile = () => new Promise((resolve) => setTimeout(resolve, 150));

/** The last submit got no answer: one toast tells it, `times` so far, and nothing was sent again by itself. */
export async function toldNoAnswer(
  times = 1,
  title = "The server did not answer",
) {
  const submits = sent.mock.calls.length;
  await waitFor(() => expect(toasted).toHaveBeenCalledTimes(times));
  await aWhile();
  await expect(toasted).toHaveBeenCalledTimes(times);
  await expect(toasted).toHaveBeenLastCalledWith(title);
  await expect(sent).toHaveBeenCalledTimes(submits);
}

/** A request without a page of the app also shows a toast, in place of Inertia's dialog. */
export function asInProduction() {
  const client = getNotificationsClient();
  // The kit's own text, read when it is shown: the story sets its language later.
  client?.configure({
    errorToasts: {
      network: {
        get title() {
          return getI18n().t("core.form.no_answer.title");
        },
        get description() {
          return getI18n().t("core.form.no_answer.description");
        },
      },
    },
  });
  toasted.mockClear();
  const seen = new Set<object>();
  const stop = client?.toast?.store.subscribe(() => {
    for (const toast of client.toast!.store.getSnapshot().toasts) {
      if (toast.type !== "error" || toast.state === "closing") continue;
      if (!seen.has(toast)) toasted(toast.title);
      seen.add(toast);
    }
  });
  return () => {
    stop?.();
    client?.configure({ errorToasts: false });
  };
}

/**
 * Holds each submit to `path` until the story calls `answer`. A refusal comes by
 * field, or as the text of a flash when it has none; `success` is the flash of an
 * accepted one. Its return undoes it, for a `beforeEach`.
 */
export function answeredByHand<P>(
  msw: Msw,
  method: Method,
  path: string,
  page: ComponentType<P>,
  respond: Respond<P>,
  refusal: Record<string, string> | string,
  success?: string,
) {
  sent.mockClear();
  let told: Pick<ReturnType<Respond<P>>, "errors" | "flash"> = {};
  msw.use(
    http[method](path, async ({ request }) => {
      sent(await request.clone().text());
      const given = await new Promise<Answer>((resolve) => {
        answer = resolve;
      });
      if (given === "no answer") return HttpResponse.error();
      if (typeof given === "number")
        return new HttpResponse(null, { status: given });
      if (given === "accepted") told = success ? { flash: { success } } : {};
      else
        told =
          typeof refusal === "string"
            ? { flash: { error: refusal } }
            : { errors: refusal };
      // Nothing returned: the route below answers.
    }),
    inertiaRoute(
      path,
      page,
      (...request) => ({ ...respond(...request), ...told }),
      method,
    ),
  );
  return asInProduction();
}
