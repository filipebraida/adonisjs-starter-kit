import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, waitFor, within } from "storybook/test";

import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";

import { Form } from "@web/app/core/ui/components/form";
import { PageModal } from "@web/app/core/ui/components/page_modal";
import CreateUserPage from "@web/app/users/ui/pages/create";
import EditUserPage from "@web/app/users/ui/pages/edit";
import ListUsersPage from "@web/app/users/ui/pages/index";
import InviteUserPage from "@web/app/users/ui/pages/invite";

import { helpRoutes } from "../../src/help_server";
import { inertiaPage, inertiaRoute, SIGNED_IN } from "../../src/inertia_page";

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
    await expect(
      within(dialog).getByRole("button", { name: "Close" }),
    ).toBeVisible();
  },
};

/** The same modal in Portuguese: its name and its close button too. Esc closes it. */
export const CreateModalPortuguese: Story = {
  ...CreateModal,
  globals: { locale: "pt" },
  async play({ userEvent }) {
    const dialog = await screen.findByRole("dialog", { name: "Criar Usuário" });
    await waitFor(() =>
      expect(
        within(dialog).getByRole("button", { name: "Fechar" }),
      ).toBeVisible(),
    );
    await waitFor(() =>
      expect(within(dialog).getByLabelText("Nome completo")).toHaveFocus(),
    );
    await userEvent.keyboard("{Escape}");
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
    await expect(
      await screen.findByText("The Email field must be a valid email address"),
    ).toBeVisible();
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
function refusedEdit(opened: string, answered: string): Story {
  return {
    ...answeredEdit(opened, answered, { email: REFUSED }),
    async play({ userEvent }) {
      const email = await screen.findByLabelText("Email");
      await userEvent.clear(email);
      await userEvent.type(email, "alan@{Enter}");
      await expect(await screen.findByText(REFUSED)).toBeVisible();
      await expect(
        screen.getByRole("dialog", { name: "Edit User" }),
      ).toBeVisible();
      await expect(screen.getByLabelText("Email")).toHaveValue("alan@");
      await expect(pageAddress()).toBe(opened);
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

function FormWithACallback() {
  return (
    <PageModal title="Edit User" description="A form with its own callback.">
      {() => (
        <Form
          route="users.update"
          routeParams={{ id: 3 }}
          options={{ onBeforeUpdate }}
        >
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" defaultValue="alan@example.com" />
        </Form>
      )}
    </PageModal>
  );
}

const pasted = refusedEdit("/users?roles%5B%5D=user", "/users?roles[]=user");

/** A form's own `onBeforeUpdate` still runs, once, with the page as it will be applied. */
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
    const email = await screen.findByLabelText("Email");
    await userEvent.type(email, "{Enter}");
    await waitFor(() => expect(onBeforeUpdate).toHaveBeenCalledOnce());
    await expect(onBeforeUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ url: "/users?roles%5B%5D=user" }),
    );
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
  "/users",
  { email: REFUSED },
);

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
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(menu).toHaveFocus());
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
