import type { Meta, StoryObj } from "@storybook/react-vite";
import type { PreferencesResponse } from "adonis-inertia-notifications/react";
import { http, HttpResponse } from "msw";
import { expect, screen, waitFor, within } from "storybook/test";

import type { Data } from "@generated/data";

import SettingsPage from "@web/app/users/ui/pages/settings";

import { helpRoutes } from "../../src/help_server";
import { inertiaPage, inertiaRoute, SIGNED_IN } from "../../src/inertia_page";

const TOKENS = [
  {
    id: "1",
    name: "CI deploy",
    lastUsedAt: "2026-11-14T10:00:00.000Z",
    expiresAt: null,
    createdAt: "2026-10-01T09:00:00.000Z",
  },
  {
    id: "2",
    name: "Local scripts",
    lastUsedAt: null,
    expiresAt: "2027-01-01T00:00:00.000Z",
    createdAt: "2026-11-10T09:00:00.000Z",
  },
];

/** The kit's preferences table as `GET /_notifications/preferences` answers it, in English. */
function preferencesOf(
  choices: {
    team?: { inbox?: boolean; mail?: boolean };
    mail?: boolean;
  } = {},
): PreferencesResponse {
  const channel = (key: string, label: string, enabled: boolean) => ({
    key,
    label,
    globalSwitch: true,
    enabled,
    digest: false,
    inbox: key === "inbox",
    push: false,
  });
  return {
    channels: [
      channel("inbox", "In the app", true),
      channel("mail", "Email", choices.mail ?? true),
    ],
    groups: [],
    categories: [
      {
        key: "account",
        label: "Account",
        description: "Security notices, such as a password reset request.",
        group: null,
        locked: true,
        channels: { inbox: true, mail: true },
        frequency: null,
      },
      {
        key: "team",
        label: "Team",
        description: "Invitations and news about your team.",
        group: null,
        locked: false,
        channels: {
          inbox: true,
          mail: true,
          ...choices.team,
        },
        frequency: null,
      },
    ],
  };
}

/** The inbox shared prop with preferences on, as the kit's config shares it. */
const INBOX_WITH_PREFERENCES: Data.SharedProps["inbox"] = {
  url: "/_notifications",
  channel: null,
  identity: "storybook",
  allowedActions: ["read", "seen"],
  counts: { unread: 0, unseen: 0, at: Date.now(), pausedUntil: null },
  latestIds: [],
  revision: null,
  categories: [],
  categoryFilter: false,
  filterCategories: [],
  tabs: [],
  selectable: false,
  pause: { presets: [30, 60, 120, "tomorrow"] },
  preferences: true,
};

/**
 * The package's preferences routes over a table the story holds: a save
 * changes it and answers it, as the server does.
 */
function preferencesServer(table: PreferencesResponse) {
  return [
    http.get("/_notifications/preferences", () => HttpResponse.json(table)),
    http.post("/_notifications/preferences", async ({ request }) => {
      const update = (await request.json()) as {
        preferences?: Record<string, Record<string, boolean>>;
        channels?: Record<string, boolean>;
      };
      for (const [category, channels] of Object.entries(
        update.preferences ?? {},
      )) {
        const row = table.categories.find((one) => one.key === category);
        if (row && !row.locked) Object.assign(row.channels, channels);
      }
      for (const [key, on] of Object.entries(update.channels ?? {})) {
        const column = table.channels.find((one) => one.key === key);
        if (column) column.enabled = on;
      }
      return HttpResponse.json(table);
    }),
  ];
}

/** The settings page with the notifications section: the table comes with the page. */
const withPreferences = (table: PreferencesResponse | null) =>
  page(
    "user",
    { notificationPreferences: table },
    { inbox: INBOX_WITH_PREFERENCES },
  );

const switchOf = (canvasElement: HTMLElement, cell: string) =>
  canvasElement.querySelector<HTMLElement>(
    `[data-inbox-preference="${cell}"]`,
  )!;

const meta = {
  // A screen's "?" opens its article in a drawer, answered from the real help.
  // Picking a language posts it and reloads Settings in that language.
  beforeEach({ msw }) {
    let locale: "en" | "pt" = "en";
    msw.use(
      ...helpRoutes(SIGNED_IN.admin.helpArticles),
      http.post("/switch/:locale", ({ params }) => {
        locale = params.locale === "pt" ? "pt" : "en";
        return new HttpResponse(null, { status: 204 });
      }),
      // A reload asks for the browser's address, which on the board is the story's.
      inertiaRoute(window.location.pathname, SettingsPage, () => ({
        ...options("admin", { tokens: TOKENS }),
        url: "/settings",
        locale,
      })),
    );
  },
  title: "Screens/Settings",
  parameters: {
    docs: {
      description: {
        component:
          "One page, sections stacked: profile, password, appearance, notifications (the package's `<NotificationPreferences>`, while the app has preferences) and API tokens for who may hold them. Each section saves on its own.",
      },
    },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const options = (
  as: "admin" | "user",
  props: Record<string, unknown>,
  extra = {},
) => ({
  component: "users/settings",
  as,
  props: {
    can: { changePassword: true, manageIdentities: true, createToken: true },
    profile: { ...SIGNED_IN[as].user, hasPassword: true },
    identities: [{ provider: "google" as const, linkedAt: null }],
    tokens: [],
    newToken: null,
    notificationPreferences: null,
    ...props,
  },
  ...extra,
});

const page = (
  as: "admin" | "user",
  props: Record<string, unknown>,
  extra = {},
) =>
  inertiaPage(SettingsPage, { url: "/settings", ...options(as, props, extra) });

export const Admin: Story = { render: () => page("admin", { tokens: TOKENS }) };

export const TokenJustCreated: Story = {
  render: () =>
    page("admin", {
      tokens: TOKENS,
      newToken: { name: "CI deploy", value: "oat_MS4xYzJmM2E0" },
    }),
};

/** The page is reloaded, not left: what was being typed is still there in the other language. */
export const SwitchingTheLanguage: Story = {
  render: () => page("admin", { tokens: TOKENS }),
  async play({ canvas, userEvent }) {
    await userEvent.click(
      canvas.getByRole("button", { name: "Change password" }),
    );
    await userEvent.type(
      canvas.getByLabelText("Current password"),
      "half-typed",
    );

    await userEvent.click(canvas.getByRole("radio", { name: "Português" }));
    await expect(await canvas.findByLabelText("Senha atual")).toHaveValue(
      "half-typed",
    );

    await userEvent.click(canvas.getByRole("radio", { name: "English" }));
    await expect(
      await canvas.findByLabelText("Current password"),
    ).toBeVisible();
  },
};

const LINKED = [
  { provider: "google" as const, linkedAt: "2026-12-01T09:00:00.000Z" },
];

/** Unlinking asks for the password in place; a refusal stays under the field. */
export const UnlinkingAnAccount: Story = {
  beforeEach({ msw }) {
    msw.use(
      inertiaRoute(
        "/settings/identities/google",
        SettingsPage,
        () => ({
          ...options("user", { identities: LINKED }),
          url: "/settings",
          errors: { currentPassword: "This is not your current password." },
        }),
        "delete",
      ),
    );
  },
  render: () => page("user", { identities: LINKED }),
  async play({ canvas, userEvent }) {
    await userEvent.click(
      canvas.getByRole("button", { name: "Unlink Google" }),
    );
    await userEvent.type(canvas.getByLabelText("Current password"), "a-guess");
    await userEvent.click(
      canvas.getByRole("button", { name: "Unlink Google" }),
    );
    await expect(
      await canvas.findByText("This is not your current password."),
    ).toBeVisible();

    await userEvent.click(canvas.getByRole("button", { name: "Cancel" }));
    await expect(canvas.queryByLabelText("Current password")).toBeNull();
    await expect(canvas.getByText("Linked on Dec 1, 2026")).toBeVisible();
  },
};

/** The provider is the only way in: it is shown, with nothing to click. */
export const OnlyAProvider: Story = {
  render: () =>
    page("user", {
      identities: LINKED,
      profile: { ...SIGNED_IN.user.user, hasPassword: false },
    }),
  async play({ canvas }) {
    await expect(
      canvas.queryByRole("button", { name: "Unlink Google" }),
    ).toBeNull();
    await expect(canvas.getByText(/Set a password first/)).toBeVisible();
  },
};

export const RegularUser: Story = { render: () => page("user", {}) };

/** Acting as someone: their password and new tokens are theirs alone, and the page says so. */
export const WhileImpersonating: Story = {
  render: () =>
    page(
      "admin",
      {
        tokens: TOKENS,
        can: {
          changePassword: false,
          manageIdentities: false,
          createToken: false,
        },
      },
      { impersonation: { returnTo: "Grace Hopper" } },
    ),
  async play({ canvas }) {
    await expect(
      canvas.getByText(
        "You are acting as this user: only they change their password.",
      ),
    ).toBeVisible();
    await expect(
      canvas.queryByRole("button", { name: "Change password" }),
    ).toBeNull();
    await expect(
      canvas.queryByRole("button", { name: "Create token" }),
    ).toBeNull();
    await expect(
      canvas.getByRole("button", { name: "Return as Grace Hopper" }),
    ).toBeVisible();
  },
};

/** The profile reads until "Edit"; Cancel, or Esc, puts it back without saving. */
export const EditingTheProfile: Story = {
  render: () => page("admin", { tokens: TOKENS }),
  async play({ canvas, userEvent }) {
    await expect(canvas.queryByLabelText("Full name")).toBeNull();
    await userEvent.click(canvas.getByRole("button", { name: "Edit" }));
    await expect(canvas.getByLabelText("Full name")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Cancel" }));
    await expect(canvas.queryByLabelText("Full name")).toBeNull();
  },
};

const openPasswordForm: Story["play"] = async ({ canvas, userEvent }) => {
  await userEvent.click(
    canvas.getByRole("button", { name: "Change password" }),
  );
  await userEvent.type(
    canvas.getByLabelText("Current password"),
    "old-password",
  );
  await userEvent.type(canvas.getByLabelText("New password"), "new-password-2");
  await userEvent.type(
    canvas.getByLabelText("Confirm password"),
    "new-password-2",
  );
};

/** The current password comes first, and a password manager tells the three apart. */
export const ChangingThePassword: Story = {
  beforeEach({ msw }) {
    msw.use(
      inertiaRoute(
        "/settings/password",
        SettingsPage,
        () => ({ ...options("user", {}), url: "/settings" }),
        "put",
      ),
    );
  },
  render: () => page("user", {}),
  async play(context) {
    const { canvas, userEvent } = context;
    await openPasswordForm(context);
    await expect(canvas.getByLabelText("Current password")).toHaveAttribute(
      "autocomplete",
      "current-password",
    );
    await expect(canvas.getByLabelText("New password")).toHaveAttribute(
      "autocomplete",
      "new-password",
    );
    await userEvent.click(canvas.getByRole("button", { name: "Save" }));
    // Closes back to reading, and says so.
    await waitFor(() =>
      expect(canvas.queryByLabelText("Current password")).toBeNull(),
    );
  },
};

/** A wrong current password: the error under its field, the form open and emptied. */
export const WrongCurrentPassword: Story = {
  beforeEach({ msw }) {
    msw.use(
      inertiaRoute(
        "/settings/password",
        SettingsPage,
        () => ({
          ...options("user", {}),
          url: "/settings",
          errors: { currentPassword: "This is not your current password." },
        }),
        "put",
      ),
    );
  },
  render: () => page("user", {}),
  async play(context) {
    const { canvas, userEvent } = context;
    await openPasswordForm(context);
    await userEvent.click(canvas.getByRole("button", { name: "Save" }));
    await expect(
      await canvas.findByText("This is not your current password."),
    ).toBeVisible();
    await expect(canvas.getByLabelText("Current password")).toHaveValue("");
    await expect(canvas.getByLabelText("Current password")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  },
};

/** Signs in with a provider only: there is no password to confirm, so it is set by the mailed link. */
export const WithoutAPassword: Story = {
  render: () =>
    page("user", {
      profile: { ...SIGNED_IN.user.user, hasPassword: false },
    }),
  async play({ canvas }) {
    await expect(
      canvas.getByRole("button", { name: "Send me the link" }),
    ).toBeVisible();
    await expect(
      canvas.queryByRole("button", { name: "Change password" }),
    ).toBeNull();
  },
};

/** The notifications section: each switch saves on its own; Account is always on. */
export const Notifications: Story = {
  beforeEach({ msw }) {
    msw.use(...preferencesServer(preferencesOf()));
  },
  render: () => withPreferences(preferencesOf()),
  async play({ canvasElement, userEvent }) {
    const table = within(
      canvasElement.querySelector<HTMLElement>("[data-inbox-preferences]")!,
    );
    await expect(
      table.getByRole("switch", { name: "Team: Email" }),
    ).toBeChecked();
    await userEvent.click(table.getByRole("switch", { name: "Team: Email" }));
    await waitFor(() =>
      expect(
        table.getByRole("switch", { name: "Team: Email" }),
      ).not.toBeChecked(),
    );
    await expect(
      table.getByRole("switch", { name: "Team: In the app" }),
    ).toBeChecked();
  },
};

/** A locked category: on, "Always on", named as disabled, and a click changes nothing. */
export const LockedCategory: Story = {
  beforeEach({ msw }) {
    msw.use(...preferencesServer(preferencesOf()));
  },
  render: () => withPreferences(preferencesOf()),
  async play({ canvasElement, userEvent }) {
    const locked = switchOf(canvasElement, "account.mail");
    await expect(locked).toHaveAttribute("aria-disabled", "true");
    await expect(locked).toHaveAccessibleName("Account: Email, Always on");
    await userEvent.click(locked);
    await expect(locked).toBeChecked();
    await expect(
      within(canvasElement).getAllByText("Always on")[0],
    ).toBeVisible();
  },
};

/** Email switched off for every category: the cells under it are disabled and say why; their choice stays. */
export const ChannelSwitchedOff: Story = {
  beforeEach({ msw }) {
    msw.use(...preferencesServer(preferencesOf({ mail: false })));
  },
  render: () => withPreferences(preferencesOf({ mail: false })),
  async play({ canvasElement }) {
    await expect(switchOf(canvasElement, "team.mail")).toHaveAccessibleName(
      "Team: Email, Email is turned off in All notifications",
    );
    await expect(switchOf(canvasElement, "team.mail")).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await expect(
      canvasElement.querySelector('[data-inbox-preference-channel="mail"]'),
    ).not.toBeChecked();
  },
};

/** A switch that cannot be saved goes back, with one error toast. */
export const SaveFails: Story = {
  beforeEach({ msw }) {
    msw.use(
      http.get("/_notifications/preferences", () =>
        HttpResponse.json(preferencesOf()),
      ),
      http.post(
        "/_notifications/preferences",
        () => new HttpResponse(null, { status: 500 }),
      ),
    );
  },
  render: () => withPreferences(preferencesOf()),
  async play({ canvasElement, userEvent }) {
    await userEvent.click(switchOf(canvasElement, "team.inbox"));
    // The toast slides in: visible once its entry ran.
    await waitFor(() =>
      expect(
        screen.getByText("Your preferences could not be saved."),
      ).toBeVisible(),
    );
    await waitFor(() =>
      expect(switchOf(canvasElement, "team.inbox")).toBeChecked(),
    );
  },
};

/** No table with the page and the load fails: the error and "Try again", which loads it. */
export const PreferencesFailToLoad: Story = {
  beforeEach({ msw }) {
    let failures = 0;
    msw.use(
      http.get("/_notifications/preferences", () =>
        failures++ < 1
          ? new HttpResponse(null, { status: 500 })
          : HttpResponse.json(preferencesOf()),
      ),
    );
  },
  render: () => withPreferences(null),
  async play({ canvas, canvasElement, userEvent }) {
    await expect(
      await canvas.findByText("The preferences could not be loaded."),
    ).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Try again" }));
    await waitFor(() =>
      expect(switchOf(canvasElement, "team.mail")).toBeChecked(),
    );
  },
};
