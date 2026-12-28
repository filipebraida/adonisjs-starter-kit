import type { Meta, StoryObj } from "@storybook/react-vite";
import { http } from "msw";
import { expect, screen, waitFor, within } from "storybook/test";

import {
  answer,
  answeredByHand,
  aWhile,
  sent,
  toasted,
} from "../../../src/form_server";
import { inertiaPage, inertiaRoute } from "../../../src/inertia_page";
import QueuePage from "./queue_page";
import RequestPage from "./request_page";
import { createDesk, type Desk } from "./requests";

const PAGES = { "approvals/index": QueuePage, "approvals/show": RequestPage };

/** Made again before each story: nothing decided in one is decided in the next. */
let desk: Desk;

const idIn = (url: URL) => url.pathname.split("/")[2];

/** The queue, as the server would send it at this address. */
const queueAt = (search = "") =>
  inertiaPage(QueuePage, {
    component: "approvals/index",
    url: `/approvals${search}`,
    props: desk.queue(new URLSearchParams(search)),
    pages: PAGES,
  });

/** One request, opened by its own address. */
const requestAt = (id: string, search = "") =>
  inertiaPage(RequestPage, {
    component: "approvals/show",
    url: `/approvals/${id}${search}`,
    props: desk.request(id, new URLSearchParams(search)),
    pages: PAGES,
  });

const meta = {
  title: "Journeys/Decide purchase requests",
  parameters: {
    viewport: {
      options: {
        phone: {
          name: "Phone",
          styles: { width: "360px", height: "740px" },
          type: "mobile",
        },
        low: {
          name: "Phone, low as with a keyboard",
          styles: { width: "360px", height: "400px" },
          type: "mobile",
        },
      },
    },
    docs: {
      description: {
        component:
          "A task across two pages: what waits for this person, and one request with its evidence and the decision. The board answers the visits, so the way there and back can be walked. Who decides, an approval that is final (and so asks first), the reason asked to return a request and what leaves the queue are rules of this example, not of approvals: what an operation causes decides whether it asks. What to copy is the composition: the queue holds only what the person can settle; the filter goes in every address; after a decision the page stays, says what was recorded and offers the next one, which the server names.",
      },
    },
  },
  beforeEach({ msw }) {
    desk = createDesk();
    let reason = "";
    msw.use(
      inertiaRoute("/approvals", QueuePage, (query) => ({
        component: "approvals/index",
        props: desk.queue(query),
      })),
      inertiaRoute("/approvals/:id", RequestPage, (query, url) => ({
        component: "approvals/show",
        props: desk.request(idIn(url), query),
      })),
      http.post("/approvals/:id/return", async ({ request }) => {
        ({ reason } = (await request.clone().json()) as { reason: string });
        // Nothing returned: the route below answers.
      }),
      inertiaRoute(
        "/approvals/:id/return",
        RequestPage,
        (query, url) => decided(query, url, "returned", reason),
        "post",
      ),
      inertiaRoute(
        "/approvals/:id/approve",
        RequestPage,
        (query, url) => decided(query, url, "approved"),
        "post",
      ),
    );
  },
  render: () => queueAt(),
} satisfies Meta;

/** The answer to a decision is the request again, at its own address, as after a redirect. */
function decided(
  query: URLSearchParams,
  url: URL,
  outcome: "approved" | "returned",
  reason?: string,
) {
  const id = idIn(url);
  const errors = desk.decide(id, outcome, reason);
  return {
    component: "approvals/show",
    url: `/approvals/${id}${url.search}`,
    props: desk.request(id, query),
    errors,
  };
}

export default meta;
type Story = StoryObj<typeof meta>;

const title = (name: string) => screen.findByRole("heading", { name });
const button = (name: string) => screen.findByRole("button", { name });
const link = (name: string) => screen.findByRole("link", { name });

type User = {
  click(element: Element): Promise<void>;
  type(element: Element, text: string): Promise<void>;
};

/** On screen from top to bottom, with nothing over it. */
function uncovered(element: Element) {
  const { left, top, bottom, width } = element.getBoundingClientRect();
  return [top + 2, bottom - 2].every((y) =>
    element.contains(document.elementFromPoint(left + width / 2, y)),
  );
}

async function approve(userEvent: User) {
  await userEvent.click(await button("Approve"));
  const dialog = within(await screen.findByRole("alertdialog"));
  await userEvent.click(
    dialog.getByRole("button", { name: "Approve request" }),
  );
}

async function giveBack(userEvent: User, reason: string) {
  await userEvent.click(await button("Return"));
  await userEvent.type(
    await screen.findByLabelText("What needs to be adjusted"),
    reason,
  );
  await userEvent.click(await button("Return request"));
}

/** To walk by hand: nothing runs by itself. */
export const Start: Story = {};

/** From the first request to the last: approve, take the next one, return, leave the selection, end. */
export const FromFirstToLast: Story = {
  async play({ userEvent }) {
    await title("To decide");
    await expect(
      screen.getByText("4 requests wait for your decision."),
    ).toBeVisible();
    // Waiting, but for someone else.
    await expect(
      screen.queryByText("Barcode readers for the front desk"),
    ).toBeNull();
    await userEvent.click(screen.getByRole("radio", { name: /Laboratories/ }));
    await waitFor(() =>
      expect(screen.queryByText("Projector for the auditorium")).toBeNull(),
    );

    await userEvent.click(await link("Review Laboratory microscopes"));
    await title("Laboratory microscopes");
    await approve(userEvent);

    // It stays, says so, and offers the next one.
    const result = await title("You approved this request");
    await waitFor(() => expect(result).toHaveFocus());
    await title("Laboratory microscopes");
    await expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
    await expect(screen.queryByRole("button", { name: "Return" })).toBeNull();
    await expect(
      screen.getByText("Next for you in Laboratories"),
    ).toBeVisible();
    await userEvent.click(await link("Open next request"));

    await title("Supplies for the practical classes");
    await giveBack(userEvent, "Gloves in two sizes.");
    await title("You returned this request");
    await expect(screen.getByText("Gloves in two sizes.")).toBeVisible();

    // The end of the selection is not the end of the work.
    await expect(
      screen.getByText("Nothing waits for you in Laboratories"),
    ).toBeVisible();
    await expect(
      screen.getByText("2 requests still wait for you in other teams."),
    ).toBeVisible();
    await userEvent.click(await link("See all that wait"));

    await userEvent.click(await link("Review Projector for the auditorium"));
    await approve(userEvent);
    await title("You approved this request");
    await userEvent.click(await link("Open next request"));
    await title(
      "Replacement of the storage servers and the yearly support contract",
    );
    await approve(userEvent);
    await title("You approved this request");
    await expect(
      screen.getByText("Nothing else waits for your decision."),
    ).toBeVisible();
    await expect(
      screen.queryByRole("link", { name: "Open next request" }),
    ).toBeNull();
    await userEvent.click(await link("Back to the queue"));
    await expect(
      await screen.findByText("Nothing waits for your decision"),
    ).toBeVisible();
  },
};

/** The filter survives the way back, by the page's link and by the browser's Back and Forward. */
export const ThereAndBack: Story = {
  render: () => queueAt("?team=laboratories"),
  async play({ userEvent }) {
    const chosen = () =>
      waitFor(() =>
        expect(
          screen.getByRole("radio", { name: /Laboratories/ }),
        ).toBeChecked(),
      );
    await userEvent.click(await link("Review Laboratory microscopes"));
    await title("Laboratory microscopes");
    await userEvent.click(
      within(screen.getByRole("navigation", { name: "Breadcrumb" })).getByRole(
        "link",
        { name: "To decide" },
      ),
    );
    await chosen();
    await expect(screen.queryByText("Projector for the auditorium")).toBeNull();

    window.history.back();
    await title("Laboratory microscopes");
    window.history.back();
    await chosen();
    window.history.forward();
    await title("Laboratory microscopes");

    // Decided while it was open: the browser's Back does not bring the old queue.
    desk.decide("2026-0418", "approved");
    window.history.back();
    await chosen();
    await waitFor(() =>
      expect(screen.queryByText("Laboratory microscopes")).toBeNull(),
    );
  },
};

/** Without a reason the server refuses, under the field; with one, the page says what was recorded. */
export const ReasonRefused: Story = {
  render: () => requestAt("2026-0421"),
  async play({ userEvent }) {
    await userEvent.click(await button("Return"));
    const field = await screen.findByLabelText("What needs to be adjusted");
    await expect(field).toHaveFocus();
    await userEvent.click(await button("Return request"));
    await waitFor(() =>
      expect(field).toHaveAccessibleDescription(
        "Say what needs to be adjusted.",
      ),
    );
    await expect(screen.queryByText("You returned this request")).toBeNull();
    await userEvent.type(field, "Include the installation.");
    await userEvent.click(await button("Return request"));
    await title("You returned this request");
  },
};

/** Leaving with a reason typed asks first, by a link and by Cancel. */
export const LeavingWithReason: Story = {
  render: () => requestAt("2026-0421", "?team=facilities"),
  async play({ userEvent }) {
    await userEvent.click(await button("Return"));
    const field = await screen.findByLabelText("What needs to be adjusted");
    await userEvent.type(field, "Include the installation.");
    for (const way of [
      within(screen.getByRole("navigation", { name: "Breadcrumb" })).getByRole(
        "link",
        { name: "To decide" },
      ),
      screen.getByRole("button", { name: "Cancel" }),
    ]) {
      await userEvent.click(way);
      await userEvent.click(await button("Keep editing"));
      await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
      await expect(field).toHaveValue("Include the installation.");
    }
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await userEvent.click(await button("Discard changes"));
    await button("Approve");
    await waitFor(async () => expect(await button("Return")).toHaveFocus());
  },
};

/** The connection fails: the reason stays, nothing is sent again by itself, and nothing says it was recorded. */
export const NoAnswer: Story = {
  globals: { viewport: { value: "low" } },
  render: () => requestAt("2026-0421"),
  beforeEach: ({ msw }) =>
    answeredByHand(
      msw,
      "post",
      "/approvals/:id/return",
      RequestPage,
      (query, url) => decided(query, url, "returned", "Include installation."),
      {},
    ),
  async play({ userEvent }) {
    // Low as with a keyboard, and the decision is still in reach.
    await waitFor(async () =>
      expect(uncovered(await button("Approve"))).toBe(true),
    );
    await giveBack(userEvent, "Include installation.");
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    answer("no answer");
    // Seen whole, without looking for it; the keyboard stays.
    const notice = (
      await screen.findByText("The server did not answer")
    ).closest("[role=alert]")!;
    await waitFor(() => expect(uncovered(notice)).toBe(true));
    await expect(uncovered(screen.getByRole("banner"))).toBe(true);
    await expect(await button("Return request")).toHaveFocus();
    await aWhile();
    await expect(sent).toHaveBeenCalledOnce();
    await expect(toasted).not.toHaveBeenCalled();
    await expect(
      screen.getByLabelText("What needs to be adjusted"),
    ).toHaveValue("Include installation.");
    await expect(screen.queryByText("You returned this request")).toBeNull();

    await userEvent.click(await button("Return request"));
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(2));
    answer("accepted");
    await title("You returned this request");
  },
};

/** Someone else decided while the reason was being written: what stands, what was not sent, and the next one. */
export const DecidedMeanwhile: Story = {
  render: () => requestAt("2026-0418", "?team=laboratories"),
  async play({ userEvent }) {
    await button("Return");
    desk.decidedBy("Marta Reis", "2026-0418", "approved");
    await giveBack(userEvent, "Ask for a second quote.");
    await expect(
      await screen.findByText("Your decision was not recorded"),
    ).toBeVisible();
    await title("Marta Reis approved this request");
    await expect(screen.getByText("Ask for a second quote.")).toBeVisible();
    await expect(
      screen.queryByRole("button", { name: "Return request" }),
    ).toBeNull();
    await link("Open next request");
  },
};

/** The permission went away with the page open. */
export const PermissionLost: Story = {
  render: () => requestAt("2026-0418"),
  async play({ userEvent }) {
    await button("Approve");
    desk.loses("2026-0418");
    await approve(userEvent);
    await expect(
      await screen.findByText("You can no longer decide this request."),
    ).toBeVisible();
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
    await expect(screen.getByText("Waiting")).toBeVisible();
  },
};

/** Opened by its address, by someone who can read it and not decide it: it is not in their queue. */
export const OnlyToRead: Story = {
  render: () => requestAt("2026-0426"),
  async play({ userEvent }) {
    await title("Another person decides this request");
    await expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
    await userEvent.click(await link("Back to the queue"));
    await expect(
      await screen.findByText("4 requests wait for your decision."),
    ).toBeVisible();
  },
};

/** An old link to a request that someone else already returned. */
export const AlreadyDecided: Story = {
  beforeEach() {
    desk.decidedBy(
      "Marta Reis",
      "2026-0421",
      "returned",
      "The mount does not hold this model.",
    );
  },
  render: () => requestAt("2026-0421"),
  async play() {
    await title("Marta Reis returned this request");
    await expect(
      screen.queryByText("Your decision was not recorded"),
    ).toBeNull();
  },
};

/** Nothing in this team, and still work in the others. */
export const NothingInTeam: Story = {
  beforeEach() {
    desk.decide("2026-0422", "approved");
  },
  render: () => queueAt("?team=technology"),
  async play({ userEvent }) {
    await expect(
      await screen.findByText("Nothing waits for you in Technology"),
    ).toBeVisible();
    await userEvent.click(await link("See all that wait"));
    await link("Review Laboratory microscopes");
  },
};

/** The whole queue settled. */
export const NothingLeft: Story = {
  beforeEach() {
    for (const { id } of desk.queue(new URLSearchParams()).requests)
      desk.decide(id, "approved");
  },
};

/** To walk by hand on a phone: the request is one step of a task, with its way back and no tab bar. */
export const StartOnAPhone: Story = {
  globals: { viewport: { value: "phone" }, locale: "pt" },
};

/** The tab bar leaves while a request is open and comes back with the queue; the way back guards what was typed. */
export const OnAPhone: Story = {
  ...StartOnAPhone,
  render: () => queueAt("?team=laboratories"),
  async play({ userEvent }) {
    const tabs = () => screen.queryByRole("link", { name: /Fornecedores/ });
    await link("Analisar Microscópios do laboratório");
    await expect(tabs()).toBeVisible();
    await userEvent.click(await link("Analisar Microscópios do laboratório"));
    await waitFor(async () =>
      expect(uncovered(await button("Aprovar"))).toBe(true),
    );
    await expect(tabs()).toBeNull();

    await userEvent.click(await button("Devolver"));
    const field = await screen.findByLabelText("O que precisa ser ajustado");
    await waitFor(() => expect(uncovered(field)).toBe(true));
    await userEvent.type(field, "Incluir o orçamento.");
    await userEvent.click(await link("A decidir"));
    await userEvent.click(await button("Continuar editando"));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await expect(field).toHaveValue("Incluir o orçamento.");

    await userEvent.click(await button("Devolver pedido"));
    const result = await title("Você devolveu este pedido");
    await waitFor(() => expect(uncovered(result)).toBe(true));
    await expect(uncovered(await link("Abrir próximo pedido"))).toBe(true);
    // One way back, not two.
    await expect(
      screen.queryByRole("link", { name: "Voltar para a fila" }),
    ).toBeNull();
    await userEvent.click(await link("A decidir"));
    await link("Analisar Material para as aulas práticas");
    await expect(screen.queryByText("Projetor para o auditório")).toBeNull();
    await expect(tabs()).toBeVisible();
  },
};
