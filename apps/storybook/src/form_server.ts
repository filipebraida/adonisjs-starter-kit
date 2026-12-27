import type { ComponentType } from "react";
import { http, HttpResponse } from "msw";
import { getNotificationsClient } from "adonis-inertia-notifications/react";
import { fn } from "storybook/test";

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

/** A request without a page of the app also shows a toast, in place of Inertia's dialog. */
export function asInProduction() {
  const client = getNotificationsClient();
  client?.configure({ errorToasts: true });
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

/** Holds each submit to `path` until the story calls `answer`. Its return undoes it, for a `beforeEach`. */
export function answeredByHand<P>(
  msw: Msw,
  method: Method,
  path: string,
  page: ComponentType<P>,
  respond: Respond<P>,
  refusal: Record<string, string>,
) {
  sent.mockClear();
  let errors = {};
  msw.use(
    http[method](path, async ({ request }) => {
      sent(await request.clone().text());
      const given = await new Promise<Answer>((resolve) => {
        answer = resolve;
      });
      if (given === "no answer") return HttpResponse.error();
      if (typeof given === "number")
        return new HttpResponse(null, { status: given });
      errors = given === "refused" ? refusal : {};
      // Nothing returned: the route below answers.
    }),
    inertiaRoute(
      path,
      page,
      (...request) => ({ ...respond(...request), errors }),
      method,
    ),
  );
  return asInProduction();
}
