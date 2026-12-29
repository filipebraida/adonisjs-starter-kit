import { Link, router } from "@inertiajs/react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { http, HttpResponse } from "msw";
import { useState } from "react";
import { inbox } from "adonis-inertia-notifications/client/inbox";
import { getNotificationsClient } from "adonis-inertia-notifications/react";
import { expect, fn, screen, waitFor, within } from "storybook/test";

import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";

import { Form } from "@web/app/core/ui/components/form";
import { FormFailure } from "@web/app/core/ui/components/form_failure";
import { PageModal } from "@web/app/core/ui/components/page_modal";
import { SubmitButton } from "@web/app/core/ui/components/submit_button";
import CreateUserPage from "@web/app/users/ui/pages/create";
import EditUserPage from "@web/app/users/ui/pages/edit";
import ListUsersPage from "@web/app/users/ui/pages/index";
import InviteUserPage from "@web/app/users/ui/pages/invite";

import {
  answer,
  answeredByHand as holdSubmits,
  asInProduction,
  aWhile,
  sent,
  toasted,
} from "../../src/form_server";
import { actOnExit, clickAt } from "../../src/closing";
import { deletes } from "../../src/confirmation";
import { helpRoutes } from "../../src/help_server";
import { inertiaPage, inertiaRoute, SIGNED_IN } from "../../src/inertia_page";
import { ON_A_PHONE, pressKey, walk } from "../../src/keyboard_focus";
import { pressEscape } from "../../src/press_escape";
import { applyMedia, reduceMotion } from "../../src/reduced_motion";

type Row = {
  id: number;
  fullName: string | null;
  email: string;
  roles: string[];
  createdAt: string;
};

const NAMES = [
  "Barbara Liskov",
  "Margaret Hamilton",
  "Edsger Dijkstra",
  "Donald Knuth",
  "Frances Allen",
  "Ken Thompson",
  "Radia Perlman",
  "Tim Berners-Lee",
  "Katherine Johnson",
  "John McCarthy",
  "Hedy Lamarr",
  "Linus Torvalds",
  "Adele Goldberg",
  "Niklaus Wirth",
  "Shafi Goldwasser",
  "Leslie Lamport",
  "Annie Easley",
  "Dennis Ritchie",
  "Sophie Wilson",
];

const USERS: Row[] = [
  {
    id: 1,
    fullName: "Ada Lovelace",
    email: "ada@example.com",
    roles: ["admin"],
    createdAt: "2026-09-01T10:00:00.000Z",
  },
  {
    id: 2,
    fullName: "Grace Hopper",
    email: "grace@example.com",
    roles: ["manager"],
    createdAt: "2026-10-12T10:00:00.000Z",
  },
  {
    id: 3,
    fullName: "Alan Turing",
    email: "alan@example.com",
    roles: ["user"],
    createdAt: "2026-11-02T10:00:00.000Z",
  },
  {
    id: 4,
    fullName: null,
    email: "no-name@example.com",
    roles: ["reviewer"],
    createdAt: "2026-11-14T10:00:00.000Z",
  },
  ...NAMES.map((name, index) => ({
    id: 5 + index,
    fullName: name,
    email: `${name.split(" ")[0].toLowerCase()}@example.com`,
    roles: [index % 5 === 0 ? "manager" : "user"],
    createdAt: new Date(Date.UTC(2026, 6, 1 + index * 3)).toISOString(),
  })),
];

type As = "admin" | "manager";

/** What the users controller does with the query string, over the rows above. */
function usersPage(as: As, query: URLSearchParams) {
  const q = (query.get("q") ?? "").trim().toLowerCase();
  const roles = [...query.getAll("roles[]"), ...query.getAll("roles")];
  const sort = query.get("sort") as keyof Row | null;
  const order = query.get("order") === "desc" ? "desc" : "asc";
  const perPage = Number(query.get("perPage") ?? 10);
  const currentPage = Number(query.get("page") ?? 1);

  let rows = USERS.filter(
    (row) =>
      (!q || `${row.fullName ?? ""} ${row.email}`.toLowerCase().includes(q)) &&
      (roles.length === 0 || row.roles.some((role) => roles.includes(role))),
  );
  if (sort) {
    rows = [...rows].sort((a, b) => {
      const result = String(a[sort] ?? "").localeCompare(String(b[sort] ?? ""));
      return order === "desc" ? -result : result;
    });
  }
  const lastPage = Math.max(1, Math.ceil(rows.length / perPage));
  const data = rows.slice((currentPage - 1) * perPage, currentPage * perPage);

  return {
    component: "users/index",
    as,
    props: {
      users: {
        data,
        metadata: {
          total: rows.length,
          perPage,
          currentPage,
          lastPage,
          firstPage: 1,
        },
      },
      q: q || null,
      selectedRoles: roles,
      institutionalRoles: ["reviewer"],
      can:
        as === "admin"
          ? { create: true, invite: true, viewActivity: true }
          : { create: true, invite: true, viewActivity: false },
      rowCan: Object.fromEntries(
        data.map((row) => [
          row.id,
          as === "admin"
            ? { update: true, delete: row.id !== 1, impersonate: row.id !== 1 }
            : { update: false, delete: false, impersonate: false },
        ]),
      ),
      sort: sort ?? null,
      order: sort ? order : null,
    },
  };
}

/** The page as first rendered, plus a fake server for its search, filter, sort and pages. */
function story(as: As, search = ""): Story {
  return {
    beforeEach({ msw }) {
      msw.use(
        inertiaRoute("/users", ListUsersPage, (query) => usersPage(as, query)),
        // Not on the board. The real server says so too, but late when it is busy.
        http.get("/roles", () => new HttpResponse(null, { status: 404 })),
      );
    },
    render: () =>
      inertiaPage(ListUsersPage, {
        url: "/users",
        ...usersPage(as, new URLSearchParams(search)),
      }),
  };
}

const meta = {
  // A screen's "?" opens its article in a drawer, answered from the real help.
  beforeEach({ msw }) {
    msw.use(...helpRoutes(SIGNED_IN.admin.helpArticles));
    // A page-modal closes when the page under it arrives.
    msw.use(
      inertiaRoute("/users", ListUsersPage, (query) =>
        usersPage("admin", query),
      ),
    );
  },
  title: "Screens/Users",
  parameters: {
    docs: {
      description: {
        component:
          "The real page. Search, the role filter, sorting and paging work: a fake server in the story answers them as the controller would.",
      },
    },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Searching asks the fake server and redraws the rows; a link to a screen no
 * story answers shows the notice and leaves the board where it was.
 */
export const Admin: Story = {
  ...story("admin"),
  async play({ canvas, userEvent }) {
    await userEvent.type(canvas.getByPlaceholderText("Search..."), "grace");
    await waitFor(() =>
      expect(
        canvas.queryByText("Ada Lovelace", { selector: "td *, td" }),
      ).toBeNull(),
    );
    await expect(canvas.getByText("Grace Hopper")).toBeVisible();

    await userEvent.click(canvas.getByRole("link", { name: "Roles" }));
    await waitFor(() =>
      expect(screen.getByText("Not on the board")).toBeVisible(),
    );
    await expect(canvas.getByRole("heading", { name: "Users" })).toBeVisible();
  },
};

export const Manager = story("manager");

export const NoMatch = story("admin", "q=zed");

const LONG: Row[] = [
  {
    id: 101,
    fullName: "Maria Aparecida dos Santos Albuquerque de Vasconcelos e Silva",
    email:
      "maria.aparecida.dos.santos.albuquerque.vasconcelos@departamento.example.com",
    roles: ["reviewer"],
    createdAt: "2026-11-20T10:00:00.000Z",
  },
  {
    id: 102,
    fullName: null,
    email: "a".repeat(58) + "@example.com",
    roles: ["user"],
    createdAt: "2026-11-21T10:00:00.000Z",
  },
];

function longPage() {
  const page = usersPage("admin", new URLSearchParams());
  const { users, rowCan } = page.props;
  return {
    ...page,
    props: {
      ...page.props,
      users: { ...users, data: [...LONG, ...users.data.slice(0, 8)] },
      rowCan: {
        ...rowCan,
        ...Object.fromEntries(
          LONG.map((row) => [
            row.id,
            { update: true, delete: true, impersonate: true },
          ]),
        ),
      },
    },
  };
}

/** Long names and e-mails wrap: every row keeps its actions inside the card, at any width. */
export const LongText: Story = {
  render: () => inertiaPage(ListUsersPage, { url: "/users", ...longPage() }),
  async play({ canvas, canvasElement }) {
    const card = canvasElement
      .querySelector("[data-slot=data-table]")!
      .getBoundingClientRect();
    for (const button of canvas.getAllByRole("button", { name: "Open menu" })) {
      await expect(button.getBoundingClientRect().right).toBeLessThanOrEqual(
        card.right,
      );
    }
  },
};

/** On a phone what takes the focus stops above the tab bar, and a menu gives it back there. */
export const ByKeyboardOnAPhone: Story = {
  ...ON_A_PHONE,
  render: LongText.render,
  async play({ canvas }) {
    // Only the tests can press the browser's Tab.
    if (import.meta.env.MODE !== "test") return;
    const tabBar = canvas.getByRole("navigation", { name: "Main navigation" });
    const { stops, ...covered } = await walk(tabBar);
    await expect(stops).toContain("Open menu");
    await expect(covered).toEqual({ hidden: [], cut: [] });

    const menu = canvas.getAllByRole("button", { name: "Open menu" }).at(-1)!;
    menu.focus();
    const { bottom } = menu.getBoundingClientRect();
    await expect(bottom).toBeLessThan(tabBar.getBoundingClientRect().top);
    await pressKey("{Enter}");
    await screen.findByRole("menu");
    await pressEscape();
    await waitFor(() => expect(menu).toHaveFocus());
    await expect(menu.getBoundingClientRect().bottom).toBe(bottom);
  },
};

/** "New user" open over the list: the page-modal the controller sends with `inertia.modal(...)`. */
export const CreateModal: Story = {
  render: () =>
    inertiaPage(ListUsersPage, {
      url: "/users",
      ...usersPage("admin", new URLSearchParams()),
      modal: {
        component: "users/create",
        Page: CreateUserPage,
        props: {
          institutionalRoles: ["reviewer"],
          canManageRoles: true,
          canGrantAdmin: true,
        },
      },
    }),
  async play({ canvas }) {
    // The modal fades in: wait for the end of its opening transition.
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "Create User" }),
      ).toBeVisible(),
    );
    await expect(canvas.getByRole("heading", { name: "Users" })).toBeVisible();
    // The keyboard starts on the first field, not on the close button.
    await waitFor(() =>
      expect(screen.getByLabelText("Full name")).toHaveFocus(),
    );
    const dialog = screen.getByRole("dialog", { name: "Create User" });
    await expect(dialog).toHaveAccessibleDescription(
      "Fill in the details below to add a new user. Click add when you're done.",
    );
    await expect(
      within(dialog).getByRole("button", { name: "Close" }),
    ).toBeVisible();
  },
};

/** The same modal in Portuguese: its name and its close button too. Esc closes it. */
export const CreateModalPortuguese: Story = {
  ...CreateModal,
  globals: { locale: "pt" },
  async play() {
    const dialog = await screen.findByRole("dialog", { name: "Criar Usuário" });
    await waitFor(() =>
      expect(
        within(dialog).getByRole("button", { name: "Fechar" }),
      ).toBeVisible(),
    );
    await waitFor(() =>
      expect(within(dialog).getByLabelText("Nome completo")).toHaveFocus(),
    );
    await pressEscape();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  },
};

/** The same modal in the dark theme: the panel follows it. */
export const CreateModalDark: Story = {
  ...CreateModal,
  globals: { theme: "dark" },
};

/** Inviting by e-mail, refused: the errors sit under their fields and nothing typed is lost. */
export const InviteModal: Story = {
  beforeEach({ msw }) {
    msw.use(
      inertiaRoute(
        "/users/invite",
        ListUsersPage,
        () => ({
          ...usersPage("admin", new URLSearchParams()),
          url: "/users",
          errors: { email: "The Email field must be a valid email address" },
        }),
        "post",
      ),
    );
  },
  render: () =>
    inertiaPage(ListUsersPage, {
      url: "/users",
      ...usersPage("admin", new URLSearchParams()),
      modal: {
        component: "users/invite",
        Page: InviteUserPage,
        props: {
          institutionalRoles: ["reviewer"],
          canManageRoles: true,
          canGrantAdmin: true,
        },
      },
    }),
  async play({ userEvent }) {
    const email = await screen.findByLabelText("Email");
    await waitFor(() => expect(email).toHaveFocus());
    await userEvent.keyboard("ana@{Enter}");
    // The modal may still be fading in.
    await waitFor(() =>
      expect(
        screen.getByText("The Email field must be a valid email address"),
      ).toBeVisible(),
    );
    await expect(email).toHaveValue("ana@");
  },
};

const REFUSED = "The Email field must be a valid email address";

/** The address Inertia keeps for the page: the board's own bar shows the story's. */
const pageAddress = () => window.history.state.page.url;

/** The edit modal over the list at `opened`; the server answers the form at `answered`. */
function answeredEdit(
  opened: string,
  answered: string,
  errors: Record<string, string>,
): Story {
  const list = usersPage("admin", new URL(opened, "http://board").searchParams);
  return {
    beforeEach({ msw }) {
      msw.use(
        inertiaRoute(
          "/users/3",
          ListUsersPage,
          () => ({ ...list, url: answered, errors }),
          "put",
        ),
        inertiaRoute("/users", ListUsersPage, () => ({
          ...list,
          url: answered,
        })),
      );
    },
    render: () =>
      inertiaPage(ListUsersPage, {
        url: opened,
        ...list,
        modal: {
          component: "users/edit",
          Page: EditUserPage,
          props: {
            user: {
              id: 3,
              fullName: "Alan Turing",
              email: "alan@example.com",
              roles: ["user"],
            },
            isSelf: false,
            institutionalRoles: ["reviewer"],
            canManageRoles: true,
            canGrantAdmin: true,
          },
        },
      }),
    async play({ userEvent }) {
      const email = await screen.findByLabelText("Email");
      await userEvent.clear(email);
      await userEvent.type(email, "alan@{Enter}");
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      await expect(pageAddress()).toBe(answered);
    },
  };
}

/** Refused at the same address, however the server spells it: the modal stays and so does the address. */
function refusedEdit(
  opened: string,
  answered: string,
  address = opened,
): Story {
  return {
    ...answeredEdit(opened, answered, { email: REFUSED }),
    async play({ userEvent }) {
      const email = await screen.findByLabelText("Email");
      await userEvent.clear(email);
      await userEvent.type(email, "alan@{Enter}");
      // The modal may still be fading in.
      await waitFor(() => expect(screen.getByText(REFUSED)).toBeVisible());
      await expect(
        screen.getByRole("dialog", { name: "Edit User" }),
      ).toBeVisible();
      await expect(screen.getByLabelText("Email")).toHaveValue("alan@");
      await expect(pageAddress()).toBe(address);
    },
  };
}

/** Refused over a list filtered from its own controls: the modal stays, with what was typed and the error. */
export const RefusedOverAFilter = refusedEdit(
  "/users?q=alan&roles[]=user",
  "/users?q=alan&roles[]=user",
);

/** The same from a pasted link, whose brackets came encoded and come back plain. */
export const RefusedOverAPastedLink = refusedEdit(
  "/users?roles%5B%5D=user",
  "/users?roles[]=user",
);

/** The same with signs the browser leaves as typed and the server encodes. */
export const RefusedOverASearchWithSigns = refusedEdit(
  "/users?q=(alan)%20!*&roles[]=user",
  "/users?q=%28alan%29%20%21%2A&roles[]=user",
);

const onBeforeUpdate = fn();
const visitCallbacks = { onBefore: fn(), onStart: fn(), onFinish: fn() };

function FormWithACallback() {
  return (
    <PageModal title="Edit User" description="A form with its own callback.">
      {() => (
        <Form
          route="users.update"
          routeParams={{ id: 3 }}
          options={{ ...visitCallbacks, onBeforeUpdate }}
        >
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            name="email"
            defaultValue="alan@example.com"
            required
          />
          <SubmitButton>Save</SubmitButton>
        </Form>
      )}
    </PageModal>
  );
}

const pasted = refusedEdit("/users?roles%5B%5D=user", "/users?roles[]=user");

/** A form's own callbacks still run, once, `onBeforeUpdate` with the page as it will be applied. An empty required field sends nothing. */
export const RefusedWithACallback: Story = {
  ...pasted,
  render: () =>
    inertiaPage(ListUsersPage, {
      url: "/users?roles%5B%5D=user",
      ...usersPage("admin", new URLSearchParams("roles[]=user")),
      modal: { component: "users/edit", Page: FormWithACallback, props: {} },
    }),
  async play({ userEvent }) {
    onBeforeUpdate.mockClear();
    for (const callback of Object.values(visitCallbacks)) callback.mockClear();
    const email = await screen.findByLabelText("Email");
    await userEvent.clear(email);
    await userEvent.keyboard("{Enter}");
    await expect(email).toBeInvalid();
    await expect(visitCallbacks.onBefore).not.toHaveBeenCalled();
    await userEvent.type(email, "alan@{Enter}");
    await waitFor(() => expect(onBeforeUpdate).toHaveBeenCalledOnce());
    await expect(onBeforeUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ url: "/users?roles%5B%5D=user" }),
    );
    for (const callback of Object.values(visitCallbacks))
      await waitFor(() => expect(callback).toHaveBeenCalledOnce());
    await expect(
      screen.getByRole("dialog", { name: "Edit User" }),
    ).toBeVisible();
  },
};

/** Accepted, the modal closes and the page takes the server's address, spelled its way. */
export const AcceptedOverAPastedLink = answeredEdit(
  "/users?roles%5B%5D=user",
  "/users?roles[]=user",
  {},
);

/** Refused but sent to another address: that is a navigation, and it is followed. */
export const RefusedToAnotherAddress = answeredEdit(
  "/users?roles[]=user",
  "/users?roles[]=admin",
  { email: REFUSED },
);

/** Refused and sent back without the query, as `redirect().back()` does by default: the modal stays. */
export const RefusedWithoutTheQuery = refusedEdit(
  "/users?roles[]=user",
  "/users",
  "/users",
);

type Msw = Parameters<NonNullable<Story["play"]>>[0]["msw"];
const OFFLINE = "You appear to be offline.";

/** The edit modal over the list, its form answered by the story, when it says so. */
const answeredByHand = {
  ...answeredEdit("/users?q=alan", "/users?q=alan", {}),
  beforeEach({ msw }: { msw: Msw }) {
    msw.use(http.get("/reports", () => HttpResponse.error()));
    const list = usersPage("admin", new URLSearchParams("q=alan"));
    return holdSubmits(
      msw,
      "put",
      "/users/3",
      ListUsersPage,
      () => ({ ...list, url: "/users?q=alan" }),
      { email: REFUSED },
    );
  },
} satisfies Story;

const NO_ANSWER = "The server did not answer";

/** Where the button sits, whatever the modal's opening animation is at. */
const box = ({
  offsetLeft,
  offsetTop,
  offsetWidth,
  offsetHeight,
}: HTMLElement) => [offsetLeft, offsetTop, offsetWidth, offsetHeight];

const saveButton = () => screen.getByRole("button", { name: "Save" });
const sending = () => screen.findByText("Sending…");

/** A new name, sent with Enter: the keyboard stays in the field. */
async function sendName(userEvent: {
  clear: (element: Element) => Promise<void>;
  type: (element: Element, text: string) => Promise<void>;
}) {
  const name = await screen.findByLabelText("Full name");
  await userEvent.clear(name);
  await userEvent.type(name, "Alan M. Turing{Enter}");
  return name;
}

/** A slow answer: Enter and clicks, together or in turn, send once. The button says so without moving. */
export const SendingSlowly: Story = {
  ...answeredByHand,
  async play({ userEvent }) {
    const name = await screen.findByLabelText("Full name");
    await userEvent.type(name, " II");
    const before = box(saveButton());
    const started = fn();
    const stop = router.on("start", started);
    // In one go, before the form renders again.
    saveButton().click();
    saveButton().click();
    (name as HTMLInputElement).form!.requestSubmit();
    await userEvent.keyboard("{Enter}{Enter}");
    await userEvent.dblClick(saveButton());

    await expect(await sending()).toBeInTheDocument();
    await expect(sent).toHaveBeenCalledOnce();
    await expect(saveButton()).toHaveFocus();
    await expect(saveButton()).toHaveAttribute("aria-disabled", "true");
    await expect(box(saveButton())).toEqual(before);

    // And once more, with the first one long at the server.
    await userEvent.click(saveButton());
    await userEvent.type(name, "{Enter}");
    await expect(started).toHaveBeenCalledOnce();
    await expect(sent).toHaveBeenCalledOnce();
    stop();
    await expect(name).toHaveValue("Alan Turing II");
  },
};

/** A quick answer: sent once, and nothing blinks. */
export const SentQuickly: Story = {
  ...answeredByHand,
  async play({ userEvent }) {
    const dialog = await screen.findByRole("dialog", { name: "Edit User" });
    let blinked = false;
    const watch = new MutationObserver(() => {
      blinked ||= dialog.querySelector("[aria-busy=true]") !== null;
    });
    watch.observe(dialog, { subtree: true, childList: true, attributes: true });
    await sendName(userEvent);
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    answer("accepted");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    watch.disconnect();
    await expect(blinked).toBe(false);
    await expect(sent).toHaveBeenCalledOnce();
    await expect(pageAddress()).toBe("/users?q=alan");
  },
};

/** Refused after a wait: the error is under its field, the rest as typed, and it can be sent again. */
export const RefusedAfterAWait: Story = {
  ...answeredByHand,
  async play({ userEvent }) {
    const name = await sendName(userEvent);
    await sending();
    answer("refused");
    // The modal may still be fading in.
    await waitFor(() => expect(screen.getByText(REFUSED)).toBeVisible());
    await waitFor(() => expect(screen.queryByText("Sending…")).toBeNull());
    await expect(name).toHaveValue("Alan M. Turing");
    await expect(name).toHaveFocus();

    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(2));
    answer("accepted");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  },
};

/** The connection fails: the modal stays with what was typed, says what is not known, and sends nothing by itself. */
export const NoAnswer: Story = {
  ...answeredByHand,
  async play({ userEvent }) {
    const name = await sendName(userEvent);
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    answer("no answer");
    const alert = await screen.findByRole("alert");
    await expect(alert).toHaveTextContent(NO_ANSWER);
    await expect(alert).toHaveTextContent(
      "We cannot tell whether it was saved. Check whether the change was applied before saving again.",
    );
    // Told once: the form's notice takes the place of the general toast.
    await aWhile();
    await expect(toasted).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(saveButton()).not.toHaveAttribute("aria-disabled"),
    );
    await expect(name).toHaveValue("Alan M. Turing");
    await expect(name).toHaveFocus();
    await expect(sent).toHaveBeenCalledOnce();
  },
};

/** The same wait in Portuguese. */
export const SendingSlowlyPortuguese: Story = {
  ...answeredByHand,
  globals: { locale: "pt" },
  async play({ userEvent }) {
    await userEvent.type(
      await screen.findByLabelText("Nome completo"),
      " II{Enter}",
    );
    await expect(await screen.findByText("Enviando…")).toBeInTheDocument();
  },
};

/** The same failure in Portuguese. */
export const NoAnswerPortuguese: Story = {
  ...answeredByHand,
  globals: { locale: "pt" },
  async play({ userEvent }) {
    await userEvent.type(
      await screen.findByLabelText("Nome completo"),
      " II{Enter}",
    );
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    answer("no answer");
    await expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não dá para saber se foi salvo. Confira se a alteração foi aplicada antes de salvar de novo.",
    );
  },
};

/** Another request fails while the form is open: the general toast tells it, and the form says nothing. */
export const NoAnswerOutsideTheForm: Story = {
  ...answeredByHand,
  async play() {
    const dialog = await screen.findByRole("dialog", { name: "Edit User" });
    // Handled, or the test takes Inertia's rejection for an error of the page.
    router.visit("/reports", { async: true, onNetworkError: () => false });
    await waitFor(() => expect(screen.getByText(OFFLINE)).toBeVisible());
    await expect(dialog).toBeVisible();
    await expect(screen.queryByText(NO_ANSWER)).toBeNull();
    await expect(sent).not.toHaveBeenCalled();
  },
};

/** Sent again after a failure: a second one is told again, an answer takes the notice away. */
export const NoAnswerThenSentAgain: Story = {
  ...answeredByHand,
  async play({ userEvent }) {
    await sendName(userEvent);
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(1));
    answer("no answer");
    const first = await screen.findByRole("alert");

    await userEvent.click(saveButton());
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(2));
    answer("no answer");
    // Another element, which a screen reader reads out again.
    await waitFor(() => expect(first).not.toBeInTheDocument());
    await expect(screen.getByRole("alert")).toHaveTextContent(NO_ANSWER);

    await userEvent.click(saveButton());
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(3));
    answer("refused");
    // The modal may still be fading in.
    await waitFor(() => expect(screen.getByText(REFUSED)).toBeVisible());
    await expect(screen.queryByText(NO_ANSWER)).toBeNull();

    await userEvent.click(saveButton());
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(4));
    answer("accepted");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await expect(pageAddress()).toBe("/users?q=alan");
    await expect(toasted).not.toHaveBeenCalled();
  },
};

/** Refused, corrected and sent again to a server that never judges it: the first error is not the second try's result. */
export const RefusedThenNotJudged: Story = {
  ...answeredByHand,
  async play({ userEvent }) {
    const email = await screen.findByLabelText("Email");
    let tries = 0;
    for (const unjudged of ["no answer", 403, 419, 500] as const) {
      await userEvent.type(email, "x{Enter}");
      tries += 1;
      await waitFor(() => expect(sent).toHaveBeenCalledTimes(tries));
      answer("refused");
      // The first time, the modal may still be fading in.
      await waitFor(() => expect(screen.getByText(REFUSED)).toBeVisible());

      await userEvent.type(email, "y{Enter}");
      tries += 1;
      await waitFor(() => expect(sent).toHaveBeenCalledTimes(tries));
      answer(unjudged);
      await waitFor(() => expect(screen.queryByText(REFUSED)).toBeNull());
      await expect((email as HTMLInputElement).value).toMatch(/xy$/);
    }
    await aWhile();
    await expect(sent).toHaveBeenCalledTimes(tries);

    // Still not saved, and judged again it shows the error of that try.
    await userEvent.click(button("Cancel"));
    await question(UNKNOWN);
    await userEvent.click(button("Keep editing"));
    await noQuestion();
    await userEvent.type(email, "{Enter}");
    tries += 1;
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(tries));
    answer("refused");
    await expect(await screen.findByText(REFUSED)).toBeVisible();
  },
};

/** Holds a request of the inbox at the server; the returned function answers it. */
async function inboxInFlight(msw: Msw) {
  const asked = fn();
  let release!: () => void;
  const released = new Promise<void>((resolve) => (release = resolve));
  msw.use(
    http.get("/_notifications", async () => {
      asked();
      await released;
      return HttpResponse.json({ items: [], nextCursor: null });
    }),
  );
  const client = getNotificationsClient()!;
  // A page's list starts this part; here there is none on screen.
  client.use(inbox());
  const loaded = client.inbox!.view().load();
  await waitFor(() => expect(asked).toHaveBeenCalledOnce());
  return async () => {
    release();
    await loaded;
  };
}

/** The inbox is loading when the form fails: the form alone tells it, also once the inbox is done. */
export const NoAnswerWhileTheInboxLoads: Story = {
  ...answeredByHand,
  async play({ userEvent, msw }) {
    const answerInbox = await inboxInFlight(msw);
    const name = await sendName(userEvent);
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    answer("no answer");
    await expect(await screen.findByRole("alert")).toHaveTextContent(NO_ANSWER);
    await aWhile();
    await expect(toasted).not.toHaveBeenCalled();

    await answerInbox();
    await aWhile();
    await expect(toasted).not.toHaveBeenCalled();
    await expect(screen.getByRole("alert")).toHaveTextContent(NO_ANSWER);
    await expect(name).toHaveValue("Alan M. Turing");
    await expect(sent).toHaveBeenCalledOnce();
  },
};

/** The toast another request left open stays: the form's failure is not the one it tells. */
export const NoAnswerUnderAnOpenToast: Story = {
  ...answeredByHand,
  async play({ userEvent }) {
    await screen.findByRole("dialog", { name: "Edit User" });
    router.visit("/reports", { async: true, onNetworkError: () => false });
    const toast = await screen.findByText(OFFLINE);
    await sendName(userEvent);
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    answer("no answer");
    await expect(await screen.findByRole("alert")).toHaveTextContent(NO_ANSWER);
    // Longer than a toast takes to leave.
    await new Promise((resolve) => setTimeout(resolve, 600));
    await expect(toast).toBeVisible();
    await expect(toasted).toHaveBeenCalledOnce();
  },
};

/** Two requests to the form's own address fail, in either order: only the one that is not the form's is told by a toast. */
export const NoAnswerTwiceAtTheSameAddress: Story = {
  ...answeredByHand,
  async play({ userEvent }) {
    const sendAnother = () =>
      router.visit("/users/3", {
        method: "put",
        async: true,
        preserveState: true,
        onNetworkError: () => false,
      });
    await screen.findByRole("dialog", { name: "Edit User" });
    sendAnother();
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(1));
    let answerOther = answer;
    await sendName(userEvent);
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(2));
    answer("no answer");
    const first = await screen.findByRole("alert");
    await aWhile();
    await expect(toasted).not.toHaveBeenCalled();
    answerOther("no answer");
    await waitFor(() => expect(toasted).toHaveBeenCalledTimes(1));

    sendAnother();
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(3));
    answerOther = answer;
    await userEvent.click(saveButton());
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(4));
    const answerForm = answer;
    answerOther("no answer");
    await waitFor(() => expect(toasted).toHaveBeenCalledTimes(2));
    await expect(first).toBeInTheDocument();
    answerForm("no answer");
    await waitFor(() => expect(first).not.toBeInTheDocument());
    await expect(screen.getByRole("alert")).toHaveTextContent(NO_ANSWER);
    await aWhile();
    await expect(toasted).toHaveBeenCalledTimes(2);
  },
};

const onNetworkError = fn();
/** Inertia's own event, for a failure no callback handled. */
const unhandled = fn(() => false);

/** The form over the list, with the consumer's own callback, and the notice or not. */
function withCallback(notice: boolean): Story {
  const Page = () => (
    <PageModal title="Edit User" description="A form with its own callback.">
      {() => (
        <Form
          route="users.update"
          routeParams={{ id: 3 }}
          options={{ onNetworkError }}
        >
          <Label htmlFor="name">Full name</Label>
          <Input id="name" name="fullName" defaultValue="Alan Turing" />
          <SubmitButton>Save</SubmitButton>
          {notice && <FormFailure>Check it first.</FormFailure>}
        </Form>
      )}
    </PageModal>
  );
  return {
    ...answeredByHand,
    beforeEach(context) {
      onNetworkError.mockReset();
      unhandled.mockClear();
      const stop = router.on("networkError", unhandled);
      const restore = answeredByHand.beforeEach(context);
      return () => {
        stop();
        restore();
      };
    },
    render: () =>
      inertiaPage(ListUsersPage, {
        url: "/users?q=alan",
        ...usersPage("admin", new URLSearchParams("q=alan")),
        modal: { component: "users/edit", Page, props: {} },
      }),
  };
}

/** The form's own callback still runs, once, with the error; told in the form, the failure goes no further. */
export const NoAnswerWithACallback: Story = {
  ...withCallback(true),
  async play({ userEvent }) {
    await sendName(userEvent);
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    answer("no answer");
    await expect(await screen.findByRole("alert")).toHaveTextContent(NO_ANSWER);
    await aWhile();
    await expect(onNetworkError).toHaveBeenCalledOnce();
    await expect(onNetworkError).toHaveBeenCalledWith(
      expect.objectContaining({ code: "ERR_NETWORK" }),
    );
    await expect(unhandled).not.toHaveBeenCalled();
    await expect(toasted).not.toHaveBeenCalled();
  },
};

function RemovableForm() {
  const [removed, setRemoved] = useState(false);
  return (
    <main className="max-w-md space-y-4 p-6">
      <Button variant="outline" onClick={() => setRemoved(true)}>
        Remove
      </Button>
      {!removed && (
        <Form
          route="users.update"
          routeParams={{ id: 3 }}
          options={{ onNetworkError: () => false }}
        >
          <Label htmlFor="name">Full name</Label>
          <Input id="name" name="fullName" defaultValue="Alan Turing" />
          <FormFailure>Check it first.</FormFailure>
        </Form>
      )}
    </main>
  );
}

/** Gone while it was sending, the form has nowhere to tell the failure: the toast does. */
export const NoAnswerAfterTheFormIsGone: Story = {
  ...answeredByHand,
  render: () =>
    inertiaPage(RemovableForm, {
      component: "users/form",
      url: "/users/3",
      props: {},
    }),
  async play({ userEvent }) {
    await sendName(userEvent);
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    await userEvent.click(screen.getByRole("button", { name: "Remove" }));
    answer("no answer");
    await waitFor(() => expect(toasted).toHaveBeenCalledOnce());
    await expect(screen.queryByText(NO_ANSWER)).toBeNull();
  },
};

/** Without a notice in the form, the toast tells every failure, held back only by the inbox, and what the callback returns is what Inertia gets. */
export const NoAnswerWithoutANotice: Story = {
  ...withCallback(false),
  async play({ userEvent, msw }) {
    const name = await sendName(userEvent);
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(1));
    answer("no answer");
    await waitFor(() => expect(screen.getByText(OFFLINE)).toBeVisible());
    await expect(toasted).toHaveBeenCalledTimes(1);
    await expect(onNetworkError).toHaveBeenCalledTimes(1);
    await expect(unhandled).toHaveBeenCalledTimes(1);
    await expect(screen.queryByText(NO_ANSWER)).toBeNull();

    onNetworkError.mockReturnValue(false);
    const answerInbox = await inboxInFlight(msw);
    await userEvent.click(saveButton());
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(2));
    answer("no answer");
    await waitFor(() => expect(onNetworkError).toHaveBeenCalledTimes(2));
    await aWhile();
    await expect(toasted).toHaveBeenCalledTimes(1);
    await answerInbox();
    await waitFor(() => expect(toasted).toHaveBeenCalledTimes(2));
    await expect(unhandled).toHaveBeenCalledTimes(1);
    await expect(name).toHaveValue("Alan M. Turing");
    await expect(sent).toHaveBeenCalledTimes(2);
  },
};

/** A submit that is cancelled leaves the form ready to send. */
export const CancelledSubmit: Story = {
  ...answeredByHand,
  async play({ userEvent }) {
    const name = await sendName(userEvent);
    await sending();
    router.cancelAll();
    await waitFor(() => expect(screen.queryByText("Sending…")).toBeNull());
    await expect(name).toHaveValue("Alan M. Turing");
    await aWhile();
    await expect(sent).toHaveBeenCalledOnce();
    await expect(toasted).not.toHaveBeenCalled();
    await expect(screen.queryByText(NO_ANSWER)).toBeNull();
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(2));
  },
};

/** What asks before the changes are thrown away. */
const question = (name = "Discard changes?") =>
  screen.findByRole("alertdialog", { name });
const noQuestion = () =>
  waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
const modalClosed = () =>
  waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
const button = (name: string) => screen.getByRole("button", { name });

type User = Parameters<NonNullable<Story["play"]>>[0]["userEvent"];

/** The edit form as it opens, with a name changed and not sent. */
async function changeName(userEvent: User) {
  const name = await screen.findByLabelText("Full name");
  await waitFor(() => expect(name).toHaveFocus());
  await userEvent.type(name, " II");
  return name;
}

/** Nothing changed: every way out closes at once. */
export const LeavingUnchanged: Story = {
  ...answeredByHand,
  async play({ userEvent }) {
    await screen.findByRole("dialog", { name: "Edit User" });
    await userEvent.click(button("Cancel"));
    await expect(screen.queryByRole("alertdialog")).toBeNull();
    await modalClosed();
  },
};

/** Changed: Cancel asks first, with the keyboard on the safe answer. */
export const LeavingWithChanges: Story = {
  ...answeredByHand,
  async play({ userEvent }) {
    await changeName(userEvent);
    await userEvent.click(button("Cancel"));
    await expect(await question()).toHaveTextContent(
      "The changes you made have not been saved yet.",
    );
    await waitFor(() => expect(button("Keep editing")).toHaveFocus());
  },
};

/** The same question in Portuguese and in the dark theme. */
export const LeavingWithChangesPortuguese: Story = {
  ...answeredByHand,
  globals: { locale: "pt", theme: "dark" },
  async play({ userEvent }) {
    await userEvent.type(await screen.findByLabelText("Nome completo"), " II");
    await userEvent.click(button("Cancelar"));
    await expect(await question("Descartar alterações?")).toHaveTextContent(
      "As alterações que você fez ainda não foram salvas.",
    );
    await expect(button("Continuar editando")).toBeInTheDocument();
    await expect(button("Descartar alterações")).toBeInTheDocument();
  },
};

/** Keep editing: what was typed is there, and the keyboard is back where it was. */
export const KeepEditing: Story = {
  ...answeredByHand,
  async play({ userEvent }) {
    const name = await changeName(userEvent);
    await userEvent.click(button("Cancel"));
    await question();
    await userEvent.click(button("Keep editing"));
    await noQuestion();
    await expect(name).toHaveValue("Alan Turing II");
    await waitFor(() => expect(button("Cancel")).toHaveFocus());

    // It asks as many times as it takes.
    await userEvent.click(button("Close"));
    await question();
  },
};

/** Discard: the modal closes, asked once, and nothing is sent. */
export const DiscardChanges: Story = {
  ...answeredByHand,
  async play({ userEvent }) {
    await changeName(userEvent);
    await userEvent.click(button("Close"));
    await question();
    await userEvent.click(button("Discard changes"));
    await modalClosed();
    await noQuestion();
    await expect(sent).not.toHaveBeenCalled();
    await expect(pageAddress()).toBe("/users?q=alan");
  },
};

/** Opened by its own link, it closes with a visit. Agreed to and failed, what was typed is still guarded. */
export const DiscardWithoutAConnection: Story = {
  ...answeredByHand,
  async play({ userEvent, msw }) {
    // Handled, or the test takes Inertia's rejection for an error of the page.
    const stop = router.on("networkError", () => false);
    const list = usersPage("admin", new URLSearchParams("q=alan"));
    msw.use(http.get("/users", () => HttpResponse.error()));
    const name = await changeName(userEvent);
    await userEvent.click(button("Cancel"));
    await question();
    await userEvent.click(button("Discard changes"));
    await waitFor(() => expect(screen.getByText(OFFLINE)).toBeVisible());
    await noQuestion();
    await expect(name).toHaveValue("Alan Turing II");

    msw.use(inertiaRoute("/users", ListUsersPage, () => list));
    await userEvent.click(button("Cancel"));
    await question();
    await userEvent.click(button("Discard changes"));
    await modalClosed();
    stop();
  },
};

/** Each change undone by hand is no change: text, a role, and a password, which also turns its confirmation on and off. */
export const ChangedAndRestored: Story = {
  ...answeredByHand,
  async play({ userEvent }) {
    const name = await changeName(userEvent);
    await userEvent.type(name, "{Backspace}{Backspace}{Backspace}");
    await expect(name).toHaveValue("Alan Turing");

    const role = screen.getByLabelText("Role");
    for (const option of ["Manager", "User"]) {
      role.focus();
      await userEvent.keyboard("{Enter}");
      await userEvent.click(
        await screen.findByRole("option", { name: option }),
      );
      await waitFor(() => expect(role).toHaveTextContent(option));
    }

    await userEvent.type(screen.getByLabelText("Password"), "s{Backspace}");
    await pressEscape();
    await expect(screen.queryByRole("alertdialog")).toBeNull();
    await modalClosed();
  },
};

/** A role is a change too, and Esc on its open list closes only the list. */
export const LeavingWithAnotherRole: Story = {
  ...answeredByHand,
  async play({ userEvent }) {
    await changeName(userEvent);
    const role = screen.getByLabelText("Role");
    role.focus();
    await userEvent.keyboard("{Enter}");
    await screen.findByRole("listbox");
    await pressEscape();
    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
    await expect(screen.queryByRole("alertdialog")).toBeNull();

    await userEvent.keyboard("{Enter}");
    await userEvent.click(
      await screen.findByRole("option", { name: "Manager" }),
    );
    await userEvent.type(
      screen.getByLabelText("Full name"),
      "{Backspace}{Backspace}{Backspace}",
    );
    await pressEscape();
    await question();
  },
};

/** Nothing changed: Esc on an open list closes only the list, and the next one closes the modal. */
export const EscOnAnOpenList: Story = {
  ...answeredByHand,
  async play({ userEvent }) {
    const role = await screen.findByLabelText("Role");
    role.focus();
    await userEvent.keyboard("{Enter}");
    await screen.findByRole("listbox");
    await pressEscape();
    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
    await aWhile();
    await expect(screen.getByRole("dialog")).toBeVisible();
    await pressEscape();
    await modalClosed();
  },
};

/** Esc asks; Esc again closes only the question, and the keyboard is back in the field. */
export const EscWithChanges: Story = {
  ...answeredByHand,
  async play({ userEvent }) {
    const name = await changeName(userEvent);
    for (let time = 0; time < 2; time++) {
      await pressEscape();
      await question();
      await waitFor(() => expect(button("Keep editing")).toHaveFocus());
      await pressEscape();
      await noQuestion();
      await expect(screen.getByRole("dialog")).toBeVisible();
      await waitFor(() => expect(name).toHaveFocus());
    }
    await expect(name).toHaveValue("Alan Turing II");
  },
};

/** A click outside asks as Cancel does. */
export const ClickOutsideWithChanges: Story = {
  ...answeredByHand,
  async play({ userEvent }) {
    await changeName(userEvent);
    await userEvent.click(screen.getByRole("dialog"));
    await question();
  },
};

/** Refused, what was typed is still not saved: leaving asks. */
export const LeavingAfterARefusal: Story = {
  ...answeredByHand,
  async play({ userEvent }) {
    const name = await sendName(userEvent);
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    answer("refused");
    await screen.findByText(REFUSED);
    await userEvent.click(button("Cancel"));
    await question();
    await userEvent.click(button("Keep editing"));
    await noQuestion();
    await expect(name).toHaveValue("Alan M. Turing");
    await expect(screen.getByText(REFUSED)).toBeVisible();
  },
};

/** A refusal clears the passwords: with nothing else changed, there is nothing left to lose. */
export const LeavingAfterARefusedPassword: Story = {
  ...answeredByHand,
  async play({ userEvent }) {
    await userEvent.type(
      await screen.findByLabelText("Password"),
      "synthetic{Enter}",
    );
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    answer("refused");
    await screen.findByText(REFUSED);
    await waitFor(() =>
      expect(screen.getByLabelText("Password")).toHaveValue(""),
    );
    await userEvent.click(button("Cancel"));
    await expect(screen.queryByRole("alertdialog")).toBeNull();
    await modalClosed();
  },
};

const UNKNOWN = "Leave without knowing if it was saved?";

/** No answer came: the question does not say that nothing was saved. */
export const LeavingAfterNoAnswer: Story = {
  ...answeredByHand,
  async play({ userEvent }) {
    await sendName(userEvent);
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    answer("no answer");
    await screen.findByRole("alert");
    await pressEscape();
    await expect(await question(UNKNOWN)).toHaveTextContent(
      "Leaving does not undo what it saved, and what you typed here is lost.",
    );
    await expect(button("Leave anyway")).toBeInTheDocument();
    await expect(sent).toHaveBeenCalledOnce();
  },
};

/** The same in Portuguese. */
export const LeavingAfterNoAnswerPortuguese: Story = {
  ...answeredByHand,
  globals: { locale: "pt" },
  async play({ userEvent }) {
    await userEvent.type(
      await screen.findByLabelText("Nome completo"),
      " II{Enter}",
    );
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    answer("no answer");
    await screen.findByRole("alert");
    await userEvent.click(button("Cancelar"));
    await question("Sair sem saber se foi salvo?");
    await expect(button("Sair mesmo assim")).toBeInTheDocument();
  },
};

/** While it sends, leaving asks too; saved in the meantime, the question goes away by itself. */
export const LeavingWhileSending: Story = {
  ...answeredByHand,
  async play({ userEvent }) {
    await sendName(userEvent);
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    await userEvent.click(button("Cancel"));
    await question(UNKNOWN);
    answer("accepted");
    await noQuestion();
    await modalClosed();
    await expect(sent).toHaveBeenCalledOnce();
    // The page tells it was saved, though the person was about to leave.
    await expect(await screen.findByText("User saved")).toBeInTheDocument();
  },
};

const asked = fn();

/** Saved: it closes without asking. */
export const SavedAsksNothing: Story = {
  ...answeredByHand,
  async play({ userEvent }) {
    asked.mockClear();
    const watch = new MutationObserver(() => {
      if (screen.queryByRole("alertdialog")) asked();
    });
    watch.observe(document.body, { subtree: true, childList: true });
    await sendName(userEvent);
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    answer("accepted");
    await modalClosed();
    watch.disconnect();
    await expect(asked).not.toHaveBeenCalled();
  },
};

/**
 * Refused by a rule of the business, with no field to blame: the redirect
 * brings a key that no field shows. It is not a success, and leaving asks.
 */
export const RefusedWithoutAField: Story = {
  ...answeredByHand,
  beforeEach({ msw }) {
    sent.mockClear();
    const list = usersPage("admin", new URLSearchParams("q=alan"));
    msw.use(
      inertiaRoute(
        "/users/3",
        ListUsersPage,
        () => {
          sent();
          return {
            ...list,
            url: "/users?q=alan",
            errors: { E_LAST_ADMIN: "E_LAST_ADMIN" },
          };
        },
        "put",
      ),
    );
  },
  async play({ userEvent }) {
    const name = await sendName(userEvent);
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    await waitFor(() =>
      expect(button("Save")).not.toHaveAttribute("aria-disabled"),
    );
    await expect(screen.queryByText("User saved")).toBeNull();
    await expect(name).toHaveValue("Alan M. Turing");
    await userEvent.click(button("Cancel"));
    await question();
  },
};

/** Statuses the server answers in turn, without a page; after the last one it accepts. */
function answeredWith(...statuses: number[]) {
  return ({ msw }: { msw: Msw }) => {
    sent.mockClear();
    const list = usersPage("admin", new URLSearchParams("q=alan"));
    msw.use(
      http.put("/users/3", () => {
        sent();
        const status = statuses[sent.mock.calls.length - 1];
        if (status === 0) return HttpResponse.error();
        if (status) return new HttpResponse("Refused", { status });
        // Nothing returned: the route below answers.
      }),
      inertiaRoute(
        "/users/3",
        ListUsersPage,
        () => ({ ...list, url: "/users?q=alan" }),
        "put",
      ),
    );
    return asInProduction();
  };
}

/** The answer of this try left the form as it was, told once, by a toast. */
async function stayed(name: HTMLElement, times: number) {
  await waitFor(() => expect(sent).toHaveBeenCalledTimes(times));
  await waitFor(() =>
    expect(button("Save")).not.toHaveAttribute("aria-disabled"),
  );
  await aWhile();
  await expect(sent).toHaveBeenCalledTimes(times);
  await expect(document.querySelector("iframe")).toBeNull();
  await expect(screen.queryByText("User saved")).toBeNull();
  await expect(name).toHaveValue("Alan M. Turing");
  await expect(pageAddress()).toBe("/users?q=alan");
}

/** What leaving asks, answered with "Keep editing". */
async function leavingAsks(userEvent: User, title?: string) {
  await userEvent.click(button("Cancel"));
  await question(title);
  await userEvent.click(button("Keep editing"));
  await noQuestion();
}

/** Refused with a status, as no permission, an expired page and too many tries are: nothing was saved, and the form stays. */
export const RefusedWithAStatus: Story = {
  ...answeredByHand,
  beforeEach: answeredWith(403, 419, 429),
  async play({ userEvent }) {
    const name = await sendName(userEvent);
    for (const times of [1, 2, 3]) {
      if (times > 1) await userEvent.click(button("Save"));
      await stayed(name, times);
      await expect(toasted).toHaveBeenCalledTimes(times);
      await leavingAsks(userEvent);
    }
    await expect(toasted.mock.calls).toEqual([
      ["This action is unauthorized."],
      ["This page has expired."],
      ["Too many requests."],
    ]);

    await userEvent.click(button("Save"));
    await screen.findByText("User saved");
    await modalClosed();
  },
};

/** An error of the server may come after the change was saved. A refusal of the next try does not settle the first one. */
export const LeavingAfterAServerError: Story = {
  ...answeredByHand,
  beforeEach: answeredWith(500, 403),
  async play({ userEvent }) {
    const name = await sendName(userEvent);
    await stayed(name, 1);
    await expect(toasted).toHaveBeenCalledTimes(1);
    await leavingAsks(userEvent, UNKNOWN);

    await userEvent.click(button("Save"));
    await stayed(name, 2);
    await expect(toasted).toHaveBeenCalledTimes(2);
    await leavingAsks(userEvent, UNKNOWN);

    await userEvent.click(button("Save"));
    await screen.findByText("User saved");
    await modalClosed();
  },
};

/** The next try is answered: the notice of the one without an answer goes, but not the doubt about it. */
export const RefusedAfterNoAnswer: Story = {
  ...answeredByHand,
  beforeEach: answeredWith(0, 403),
  async play({ userEvent }) {
    const name = await sendName(userEvent);
    await expect(await screen.findByRole("alert")).toHaveTextContent(NO_ANSWER);
    await stayed(name, 1);
    await expect(toasted).not.toHaveBeenCalled();

    await userEvent.click(button("Save"));
    await stayed(name, 2);
    await expect(screen.queryByText(NO_ANSWER)).toBeNull();
    await expect(toasted).toHaveBeenCalledOnce();
    await leavingAsks(userEvent, UNKNOWN);
  },
};

/** The proxy's own page, which is not one of the app. */
export const LeavingAfterAGatewayTimeout: Story = {
  ...answeredByHand,
  beforeEach({ msw }) {
    sent.mockClear();
    msw.use(
      http.put("/users/3", () => {
        sent();
        return new HttpResponse("Gateway timeout", { status: 504 });
      }),
    );
    return asInProduction();
  },
  async play({ userEvent }) {
    await sendName(userEvent);
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    await waitFor(() =>
      expect(button("Save")).not.toHaveAttribute("aria-disabled"),
    );
    await userEvent.click(button("Cancel"));
    await question(UNKNOWN);
  },
};

const reports = fn();

function GuardedPage() {
  return (
    <main className="max-w-md space-y-4 p-6">
      <Link href="/reports">Reports</Link>
      <Form route="users.update" routeParams={{ id: 3 }} guard>
        <Label htmlFor="name">Full name</Label>
        <Input id="name" name="fullName" defaultValue="Alan Turing" />
        <SubmitButton>Save</SubmitButton>
      </Form>
    </main>
  );
}

/** A form that is a page of its own: a link asks, goes on where it was going, and a reload in place does not. */
export const LeavingAPage: Story = {
  beforeEach({ msw }) {
    reports.mockClear();
    sent.mockClear();
    const page = { component: "users/form", props: {} };
    msw.use(
      http.get("/reports", () => {
        reports();
        return HttpResponse.error();
      }),
      inertiaRoute(
        "/users/3",
        GuardedPage,
        () => {
          sent();
          return { ...page, url: "/users/3" };
        },
        "put",
      ),
    );
  },
  render: () =>
    inertiaPage(GuardedPage, {
      component: "users/form",
      url: "/users/3",
      props: {},
    }),
  async play({ userEvent }) {
    // Handled, or the test takes Inertia's rejection for an error of the page.
    const stop = router.on("networkError", () => false);
    const name = await screen.findByLabelText("Full name");
    const link = screen.getByRole("link", { name: "Reports" });
    await userEvent.type(name, " II");
    const reloaded = fn();
    // Cancelled once let through: the board has no such page to send back.
    router.reload({
      onStart: reloaded,
      onCancelToken: ({ cancel }) => cancel(),
    });
    await expect(reloaded).toHaveBeenCalledOnce();
    await expect(screen.queryByRole("alertdialog")).toBeNull();

    await userEvent.click(link);
    await question();
    await expect(reports).not.toHaveBeenCalled();
    await userEvent.click(button("Discard changes"));
    await waitFor(() => expect(reports).toHaveBeenCalledOnce());
    await noQuestion();

    // It could not leave: what was typed is here, and so is its guard.
    await expect(name).toHaveValue("Alan Turing II");
    await userEvent.click(link);
    await question();
    await userEvent.click(button("Keep editing"));
    await noQuestion();

    // Saved, it lets go; changed again, it asks again.
    await userEvent.click(button("Save"));
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    await waitFor(() =>
      expect(button("Save")).not.toHaveAttribute("aria-disabled"),
    );
    await userEvent.click(link);
    await waitFor(() => expect(reports).toHaveBeenCalledTimes(2));
    await expect(screen.queryByRole("alertdialog")).toBeNull();
    await userEvent.type(name, "I");
    await userEvent.click(link);
    await question();
    await expect(reports).toHaveBeenCalledTimes(2);
    stop();
  },
};

const formPage = { component: "users/form", url: "/users/3", props: {} };

/** Agreed to, but the exit does not happen: what was typed is still guarded. */
export const LeavingThatDoesNotHappen: Story = {
  render: () => inertiaPage(GuardedPage, formPage),
  async play({ userEvent }) {
    const name = await screen.findByLabelText("Full name");
    await userEvent.type(name, " II");
    await userEvent.click(screen.getByRole("link", { name: "Reports" }));
    await question();
    const stop = router.on("before", () => false);
    await userEvent.click(button("Discard changes"));
    await noQuestion();
    stop();

    await userEvent.click(screen.getByRole("link", { name: "Reports" }));
    await question();
    await expect(name).toHaveValue("Alan Turing II");
  },
};

/** The exit that goes on is the one that was asked for: its data, its headers and its callbacks, once each. */
export const LeavingAsItWasAsked: Story = {
  beforeEach({ msw }) {
    reports.mockClear();
    msw.use(
      http.post("/reports", async ({ request }) => {
        reports(await request.json(), request.headers.get("x-origin"));
        return HttpResponse.error();
      }),
    );
  },
  render: () => inertiaPage(GuardedPage, formPage),
  async play({ userEvent }) {
    await userEvent.type(await screen.findByLabelText("Full name"), " II");
    const on = {
      onBefore: fn(),
      onStart: fn(),
      onNetworkError: fn(() => false),
      onFinish: fn(),
    };
    router.post(
      "/reports",
      { year: 2026 },
      { preserveState: false, headers: { "x-origin": "menu" }, ...on },
    );
    await question();
    await expect(on.onStart).not.toHaveBeenCalled();
    await userEvent.click(button("Discard changes"));
    await waitFor(() => expect(on.onFinish).toHaveBeenCalledOnce());
    await expect(reports).toHaveBeenCalledExactlyOnceWith(
      { year: 2026 },
      "menu",
    );
    await expect(on.onBefore).toHaveBeenCalledOnce();
    await expect(on.onStart).toHaveBeenCalledOnce();
    await expect(on.onNetworkError).toHaveBeenCalledOnce();
  },
};

/** Deleting asks for the e-mail; giving up with the keyboard returns to the row it started from. */
export const DeleteFromTheRow: Story = {
  ...story("admin", "q=grace"),
  async play({ canvas, userEvent }) {
    const menu = canvas.getByRole("button", { name: "Open menu" });
    menu.focus();
    await userEvent.keyboard("{Enter}");
    (await screen.findByRole("menuitem", { name: "Delete" })).focus();
    await userEvent.keyboard("{Enter}");
    const dialog = await screen.findByRole("alertdialog");
    await waitFor(() =>
      expect(
        within(dialog).getByRole("button", { name: "Cancel" }),
      ).toHaveFocus(),
    );
    // Typed and given up: next time it is asked for again.
    await userEvent.type(within(dialog).getByRole("textbox"), GRACE);
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(menu).toHaveFocus());
    await openFromTheRow(userEvent, "Delete");
    await expect(
      await screen.findByPlaceholderText(/confirm deletion/),
    ).toHaveValue("");
  },
};

const GRACE = USERS.find((user) => user.email.startsWith("grace"))!.email;

async function openFromTheRow(userEvent: User, item: string) {
  screen.getByRole("button", { name: "Open menu" }).focus();
  await userEvent.keyboard("{Enter}");
  (await screen.findByRole("menuitem", { name: item })).focus();
  await userEvent.keyboard("{Enter}");
}

/** A confirmation over Grace's row, answered by the story. */
function confirmedByHand(method: "post" | "delete", path: string): Story {
  const grace = usersPage("admin", new URLSearchParams("q=grace"));
  return {
    ...story("admin", "q=grace"),
    beforeEach: ({ msw }) =>
      holdSubmits(
        msw,
        method,
        path,
        ListUsersPage,
        () => ({ ...grace, url: "/users?q=grace" }),
        { E_REFUSED: "E_REFUSED" },
      ),
  };
}
const graceId = USERS.find((user) => user.email === GRACE)!.id;

/** Deleting a user, through every answer. */
export const DeletingAUser: Story = {
  ...confirmedByHand("delete", `/users/${graceId}`),
  async play({ userEvent }) {
    await openFromTheRow(userEvent, "Delete");
    await deletes(userEvent, "Delete", GRACE);
  },
};

/** Not a deletion, and its button is not destructive; it is sent and told the same way. */
export const Impersonating: Story = {
  ...confirmedByHand("post", `/users/impersonate/${graceId}`),
  async play({ userEvent }) {
    await openFromTheRow(userEvent, "Impersonate");
    await deletes(userEvent, "Impersonate");
  },
};

/** Editing one's own account: a new e-mail or password asks for the current one. */
export const EditingOneself: Story = {
  render: () =>
    inertiaPage(ListUsersPage, {
      url: "/users",
      ...usersPage("admin", new URLSearchParams()),
      modal: {
        component: "users/edit",
        Page: EditUserPage,
        props: {
          user: {
            id: 1,
            fullName: "Ada Lovelace",
            email: "ada@example.com",
            roles: ["admin"],
          },
          isSelf: true,
          institutionalRoles: ["reviewer"],
          canManageRoles: true,
          canGrantAdmin: true,
        },
      },
    }),
  async play() {
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Edit User" })).toBeVisible(),
    );
    await expect(screen.getByLabelText("Current password")).toBeInTheDocument();
    await expect(
      screen.getByText("Needed only to change your e-mail or password."),
    ).toBeInTheDocument();
  },
};

const EMAIL_TAKEN = "The email has already been taken";

/** "New user" over the list, its form answered by the story, when it says so. */
const createdByHand = {
  ...CreateModal,
  beforeEach({ msw }: { msw: Msw }) {
    return holdSubmits(
      msw,
      "post",
      "/users",
      ListUsersPage,
      () => ({ ...usersPage("admin", new URLSearchParams()), url: "/users" }),
      { email: EMAIL_TAKEN },
    );
  },
} satisfies Story;

/** A new user, filled in with the keyboard and sent with Enter. */
async function sendNewUser(userEvent: User) {
  const name = await screen.findByLabelText("Full name");
  await waitFor(() => expect(name).toHaveFocus());
  await userEvent.keyboard("Alan Turing{Tab}alan@example.com{Enter}");
  await waitFor(() => expect(sent).toHaveBeenCalledOnce());
  return screen.getByLabelText("Email");
}

/** Sent twice in a row: one user. Refused, what was typed stays; accepted, it closes without asking. */
export const CreatingAUser: Story = {
  ...createdByHand,
  async play({ userEvent }) {
    const email = await sendNewUser(userEvent);
    await userEvent.keyboard("{Enter}");
    await userEvent.dblClick(button("Add"));
    await sending();
    await expect(button("Add")).toHaveFocus();
    await expect(sent).toHaveBeenCalledOnce();

    answer("refused");
    // The modal may still be fading in.
    await waitFor(() => expect(screen.getByText(EMAIL_TAKEN)).toBeVisible());
    await expect(email).toHaveValue("alan@example.com");
    await expect(screen.getByLabelText("Full name")).toHaveValue("Alan Turing");

    await userEvent.type(email, "{Enter}");
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(2));
    answer("accepted");
    await modalClosed();
    await expect(screen.queryByRole("alertdialog")).toBeNull();
    await expect(await screen.findByText("User saved")).toBeInTheDocument();
  },
};

/** No answer: told once, in the form, and why adding again is safe. Leaving asks. */
export const CreatingWithoutAnAnswer: Story = {
  ...createdByHand,
  async play({ userEvent }) {
    const email = await sendNewUser(userEvent);
    answer("no answer");
    await expect(await screen.findByRole("alert")).toHaveTextContent(
      "if the user was created, the email shows as already in use",
    );
    await aWhile();
    await expect(toasted).not.toHaveBeenCalled();
    await expect(sent).toHaveBeenCalledOnce();
    await expect(email).toHaveFocus();
    await expect(email).toHaveValue("alan@example.com");
    await pressEscape();
    await question(UNKNOWN);
  },
};

/** Nothing filled in, it closes at once; something typed, it asks and can be kept. */
export const LeavingANewUser: Story = {
  ...createdByHand,
  async play({ userEvent }) {
    const name = await screen.findByLabelText("Full name");
    await waitFor(() => expect(name).toHaveFocus());
    await userEvent.keyboard("Alan");
    await userEvent.click(button("Cancel"));
    await question();
    await userEvent.click(button("Keep editing"));
    await noQuestion();
    await expect(name).toHaveValue("Alan");
    await userEvent.clear(name);
    await userEvent.click(button("Cancel"));
    await expect(screen.queryByRole("alertdialog")).toBeNull();
    await modalClosed();
    await expect(sent).not.toHaveBeenCalled();
  },
};

/** The invitation over the list, its form answered by the story, when it says so. */
const invitedByHand = {
  ...InviteModal,
  beforeEach({ msw }: { msw: Msw }) {
    return holdSubmits(
      msw,
      "post",
      "/users/invite",
      ListUsersPage,
      () => ({ ...usersPage("admin", new URLSearchParams()), url: "/users" }),
      { email: EMAIL_TAKEN },
    );
  },
} satisfies Story;

const NOTE = "Welcome! Your first review is on Monday.";

/** An invitation with a note, sent once however often the button is pressed. */
async function sendInvitation(userEvent: User) {
  const email = await screen.findByLabelText("Email");
  await waitFor(() => expect(email).toHaveFocus());
  await userEvent.keyboard("alan@example.com");
  await userEvent.type(screen.getByLabelText(/^Description/), NOTE);
  await userEvent.dblClick(button("Send Invitation"));
  await waitFor(() => expect(sent).toHaveBeenCalledOnce());
}

/** Refused, the note stays; accepted, it closes without asking. */
export const SendingAnInvitation: Story = {
  ...invitedByHand,
  async play({ userEvent }) {
    await sendInvitation(userEvent);
    await sending();
    await expect(button("Send Invitation")).toHaveFocus();
    await expect(sent).toHaveBeenCalledOnce();
    answer("refused");
    // The modal may still be fading in.
    await waitFor(() => expect(screen.getByText(EMAIL_TAKEN)).toBeVisible());
    await expect(screen.queryByText("Invitation sent")).toBeNull();
    await expect(screen.getByLabelText(/^Description/)).toHaveValue(NOTE);

    await userEvent.click(button("Send Invitation"));
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(2));
    answer("accepted");
    await modalClosed();
    await expect(screen.queryByRole("alertdialog")).toBeNull();
    await expect(
      await screen.findByText("Invitation sent"),
    ).toBeInTheDocument();
  },
};

/** No answer: told once, in the form, and why sending again mails nobody twice. Leaving asks, for the note. */
export const InvitingWithoutAnAnswer: Story = {
  ...invitedByHand,
  async play({ userEvent }) {
    await sendInvitation(userEvent);
    answer("no answer");
    await expect(await screen.findByRole("alert")).toHaveTextContent(
      "the email shows as already taken and no second one goes out",
    );
    await aWhile();
    await expect(toasted).not.toHaveBeenCalled();
    await expect(screen.queryByText("Invitation sent")).toBeNull();
    await expect(sent).toHaveBeenCalledOnce();
    await pressEscape();
    await question(UNKNOWN);
    await userEvent.click(button("Keep editing"));
    await noQuestion();
    await expect(screen.getByLabelText(/^Description/)).toHaveValue(NOTE);
  },
};

const granting = {
  institutionalRoles: ["reviewer"],
  canManageRoles: true,
  canGrantAdmin: true,
};
const MODALS = {
  create: {
    address: "/users/create",
    modal: { component: "users/create", Page: CreateUserPage, props: granting },
    submit: ["post", "/users"],
  },
  invite: {
    address: "/users/invite",
    modal: { component: "users/invite", Page: InviteUserPage, props: granting },
    submit: ["post", "/users/invite"],
  },
  edit: {
    address: `/users/${graceId}/edit`,
    modal: {
      component: "users/edit",
      Page: EditUserPage,
      props: {
        user: {
          id: graceId,
          fullName: "Grace Hopper",
          email: GRACE,
          roles: ["user"],
        },
        isSelf: false,
        ...granting,
      },
    },
    submit: ["put", `/users/${graceId}`],
  },
} as const;

/**
 * The list, with a page-modal that its own link opens. Only this way it has a way
 * out to be seen: opened by its address, it goes at once with the page.
 */
function openedFromTheList(name: keyof typeof MODALS) {
  const { address, modal, submit } = MODALS[name];
  const list = {
    ...usersPage("admin", new URLSearchParams("q=grace")),
    url: "/users?q=grace",
  };
  return {
    beforeEach({ msw }: { msw: Msw }) {
      msw.use(inertiaRoute(address, ListUsersPage, () => ({ ...list, modal })));
      const [method, path] = submit;
      return holdSubmits(msw, method, path, ListUsersPage, () => list, {
        email: EMAIL_TAKEN,
      });
    },
    render: () =>
      inertiaPage(ListUsersPage, {
        ...list,
        pages: { [modal.component]: modal.Page },
      }),
  } satisfies Story;
}

/** Accepted, nothing more is sent by a click or an Enter while the modal leaves. */
async function sentOnceWhileItLeaves(userEvent: User, submit: string) {
  await userEvent.click(button(submit));
  await waitFor(() => expect(sent).toHaveBeenCalledOnce());
  const exit = actOnExit();
  answer("accepted");
  await exit.acted();
  await modalClosed();
  await aWhile();
  await expect(sent).toHaveBeenCalledOnce();
}

const openNewUser = async (userEvent: User) => {
  await userEvent.click(await screen.findByRole("link", { name: "Add" }));
  const name = await screen.findByLabelText("Full name");
  await waitFor(() => expect(name).toHaveFocus());
  return name;
};

/** Accepted and acted on again while it leaves: one user. */
export const CreatingOnceWhileItLeaves: Story = {
  ...openedFromTheList("create"),
  async play({ userEvent }) {
    await openNewUser(userEvent);
    await userEvent.keyboard("Alan Turing{Tab}alan@example.com");
    await sentOnceWhileItLeaves(userEvent, "Add");
  },
};

/** Accepted and acted on again while it leaves: one invitation. */
export const InvitingOnceWhileItLeaves: Story = {
  ...openedFromTheList("invite"),
  async play({ userEvent }) {
    await userEvent.click(await screen.findByRole("link", { name: "Invite" }));
    const email = await screen.findByLabelText("Email");
    await waitFor(() => expect(email).toHaveFocus());
    await userEvent.keyboard("alan@example.com");
    await sentOnceWhileItLeaves(userEvent, "Send Invitation");
  },
};

/** Accepted and acted on again while it leaves: saved once. */
export const SavingOnceWhileItLeaves: Story = {
  ...openedFromTheList("edit"),
  async play({ userEvent }) {
    await openFromTheRow(userEvent, "Edit");
    await changeName(userEvent);
    await sentOnceWhileItLeaves(userEvent, "Save");
  },
};

/** Left by Cancel, by Esc or by discarding, acting on it while it leaves sends nothing. Each time it opens again as new. */
export const LeavingSendsNothing: Story = {
  ...openedFromTheList("create"),
  async play({ userEvent }) {
    const ways = [
      () => userEvent.click(button("Cancel")),
      () => pressEscape(),
      async () => {
        await userEvent.keyboard("Alan");
        await userEvent.click(button("Cancel"));
        await question();
        await userEvent.click(button("Discard changes"));
      },
      () => pressEscape(),
    ];
    for (const leave of ways) {
      await expect(await openNewUser(userEvent)).toHaveValue("");
      const exit = actOnExit();
      await leave();
      await exit.acted();
      await modalClosed();
    }
    await aWhile();
    await expect(sent).not.toHaveBeenCalled();
  },
};

/** Its close button is small for the eye and takes a finger's 44px, clear of the title; a mouse gets what it sees. */
export const ClosingAModalByTouch: Story = {
  ...openedFromTheList("invite"),
  async play({ userEvent }) {
    const open = async () => {
      await userEvent.click(
        await screen.findByRole("link", { name: "Invite" }),
      );
      const dialog = await screen.findByRole("dialog");
      // At rest: the panel grows as it opens.
      await waitFor(() =>
        expect(dialog.getAnimations({ subtree: true })).toEqual([]),
      );
      return within(dialog).getByRole("button", { name: "Close" });
    };
    /** The corners of a square of `size` around the button, half a pixel in. */
    const corners = (close: Element, size: number) => {
      const { left, top, width, height } = close.getBoundingClientRect();
      const reach = size / 2 - 0.5;
      return [-reach, reach].flatMap((x) =>
        [-reach, reach].map(
          (y) => new DOMRect(left + width / 2 + x, top + height / 2 + y),
        ),
      );
    };
    const takes = (close: Element, size: number) =>
      corners(close, size).map(
        ({ x, y }) => document.elementFromPoint(x, y) === close,
      );

    let close = await open();
    await expect(close.getBoundingClientRect().width).toBe(32);
    await expect(takes(close, 34)).not.toContain(true);

    const restore = applyMedia("(pointer: coarse)");
    try {
      await expect(close.getBoundingClientRect().width).toBe(32);
      await expect(takes(close, 44)).toEqual([true, true, true, true]);
      await expect(takes(close, 48)).not.toContain(true);
      const title = document.createRange();
      title.selectNodeContents(
        screen.getByRole("heading", { name: "Invite User" }),
      );
      await expect(title.getBoundingClientRect().right).toBeLessThan(
        corners(close, 44)[0].x,
      );

      for (const corner of [0, 1, 2, 3]) {
        if (corner > 0) close = await open();
        await clickAt(userEvent, corners(close, 44)[corner]);
        await modalClosed();
      }
    } finally {
      restore();
    }
  },
};

const seconds = (value: string) =>
  parseFloat(value) / (value.endsWith("ms") ? 1000 : 1);

/** It opens and leaves at the pace of the other layers, its shade with it. With less motion it is gone at once. */
export const PaceOfAModal: Story = {
  ...openedFromTheList("create"),
  async play({ userEvent }) {
    const root = getComputedStyle(document.documentElement);
    const enter = seconds(root.getPropertyValue("--motion-enter"));
    const leave = seconds(root.getPropertyValue("--motion-leave"));
    const pace = (dialog: Element) =>
      [
        getComputedStyle(dialog.querySelector(".im-panel")!),
        getComputedStyle(dialog, "::backdrop"),
      ].map((style) => seconds(style.transitionDuration.split(",")[0]));
    /** What `read` finds in the very task that closes it. */
    const closing = async <T,>(read: (dialog: HTMLDialogElement) => T) => {
      const dialog = screen.getByRole<HTMLDialogElement>("dialog");
      const found = new Promise<T>((resolve) => {
        new MutationObserver((_, observer) => {
          observer.disconnect();
          resolve(read(dialog));
        }).observe(dialog, { attributeFilter: ["data-leaving"] });
      });
      await pressEscape();
      return found;
    };

    await openNewUser(userEvent);
    await expect(pace(screen.getByRole("dialog"))).toEqual([enter, enter]);
    await expect(await closing(pace)).toEqual([leave, leave]);
    await modalClosed();

    const restore = reduceMotion();
    try {
      await openNewUser(userEvent);
      await expect(await closing((dialog) => dialog.open)).toBe(false);
      await modalClosed();
    } finally {
      restore();
    }
  },
};
