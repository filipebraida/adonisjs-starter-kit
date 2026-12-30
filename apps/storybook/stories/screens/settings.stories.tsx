import type { Meta, StoryObj } from "@storybook/react-vite";
import type { PreferencesResponse } from "adonis-inertia-notifications/react";
import { http, HttpResponse } from "msw";
import { expect, fn, screen, waitFor, within } from "storybook/test";

import type { Data } from "@generated/data";

import SettingsPage from "@web/app/users/ui/pages/settings";

import {
  clickAt,
  countVisits,
  holdExit,
  visited,
  withoutAnimations,
} from "../../src/closing";
import {
  answer,
  answeredByHand,
  aWhile,
  sent,
  toasted,
  toldNoAnswer,
} from "../../src/form_server";
import { deletes } from "../../src/confirmation";
import { helpRoutes } from "../../src/help_server";
import { inertiaPage, inertiaRoute, SIGNED_IN } from "../../src/inertia_page";
import { ON_A_PHONE, pressKey, walk } from "../../src/keyboard_focus";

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

/**
 * On a phone the tab bar covers the foot of the page, and what takes the focus stops above
 * it, with Tab and with Shift+Tab.
 */
export const ByKeyboardOnAPhone: Story = {
  ...ON_A_PHONE,
  render: () => page("admin", { tokens: TOKENS }),
  async play({ canvas }) {
    // Only the tests can press the browser's Tab.
    if (import.meta.env.MODE !== "test") return;
    const tabBar = canvas.getByRole("navigation", { name: "Main navigation" });

    const down = await walk(tabBar);
    await expect(down.stops).toContain("Delete");
    await expect(down).toMatchObject({ hidden: [], cut: [] });

    // The page ends above the bar too, for who only scrolls.
    const main = canvas.getByRole("main");
    main.parentElement!.scrollTop = main.parentElement!.scrollHeight;
    await expect(
      main.lastElementChild!.getBoundingClientRect().bottom,
    ).toBeLessThanOrEqual(tabBar.getBoundingClientRect().top);

    const up = await walk(tabBar, "{Shift>}{Tab}{/Shift}");
    await expect(up).toMatchObject({ hidden: [], cut: [] });
  },
};

/** Lying down the phone shows half as much of the page, and the tab bar is still there. */
export const ByKeyboardWithThePhoneTurned: Story = {
  ...ON_A_PHONE,
  render: () => page("admin", { tokens: TOKENS }),
  async play({ canvas }) {
    // Only the tests can press the browser's Tab and turn the phone.
    if (import.meta.env.MODE !== "test") return;
    const { page: screenOf } = await import("vitest/browser");
    const tabBar = canvas.getByRole("navigation", { name: "Main navigation" });
    try {
      await screenOf.viewport(640, 360);
      const { stops, ...covered } = await walk(tabBar);
      await expect(stops).toContain("Delete");
      await expect(covered).toEqual({ hidden: [], cut: [] });
    } finally {
      await screenOf.viewport(360, 640);
    }
  },
};

export const TokenJustCreated: Story = {
  render: () =>
    page("admin", {
      tokens: TOKENS,
      newToken: { name: "CI deploy", value: "oat_MS4xYzJmM2E0" },
    }),
};

const copied = fn();

/** Its button says what it does and how it went, and can be used again. */
export const CopyingAToken: Story = {
  ...TokenJustCreated,
  beforeEach() {
    copied.mockReset();
    const { clipboard } = navigator;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: copied },
    });
    return () =>
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: clipboard,
      });
  },
  async play({ canvas, userEvent }) {
    const copy = canvas.getByRole("button", { name: "Copy token" });
    copied.mockRejectedValueOnce(new Error("Denied"));
    await userEvent.click(copy);
    await expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "Could not copy. Select the token and copy it by hand.",
    );

    copied.mockResolvedValueOnce(undefined);
    await userEvent.click(copy);
    await waitFor(() => expect(copy).toHaveAccessibleName("Token copied"));
    await expect(copied).toHaveBeenLastCalledWith("oat_MS4xYzJmM2E0");
  },
};

export const CopyingATokenInPortuguese: Story = {
  render: () =>
    page("admin", {
      tokens: TOKENS,
      newToken: { name: "CI deploy", value: "oat_MS4xYzJmM2E0" },
    }),
  async play({ canvas, userEvent }) {
    await userEvent.click(canvas.getByRole("radio", { name: "Português" }));
    await expect(
      await canvas.findByRole("button", { name: "Copiar token" }),
    ).toBeVisible();
    await userEvent.click(canvas.getByRole("radio", { name: "English" }));
    await canvas.findByRole("button", { name: "Copy token" });
  },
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

type Msw = Parameters<NonNullable<Story["play"]>>[0]["msw"];

const settings = () => ({
  ...options("admin", { tokens: TOKENS }),
  url: "/settings",
});

const PROFILE_SAVED = "Profile updated successfully";
const NAME_REFUSED = "The fullName field must have at least 3 characters";

/** The profile form, answered by the story, when it says so. */
const profileByHand = {
  beforeEach: ({ msw }: { msw: Msw }) =>
    answeredByHand(msw, "put", "/settings/profile", SettingsPage, settings, {
      fullName: NAME_REFUSED,
    }),
  render: () => page("admin", { tokens: TOKENS }),
} satisfies Story;

/** The picked photo and the name go together, once; a refusal loses neither. Saved, it reads again. */
export const SavingTheProfile: Story = {
  ...profileByHand,
  async play({ canvas, canvasElement, userEvent }) {
    await userEvent.click(canvas.getByRole("button", { name: "Edit" }));
    // `userEvent.upload` only pretends `files`: the browser's `FormData` would not see it.
    const picked = new DataTransfer();
    picked.items.add(new File(["synthetic"], "me.png", { type: "image/png" }));
    const photo = canvasElement.querySelector<HTMLInputElement>("#avatar")!;
    photo.files = picked.files;
    photo.dispatchEvent(new Event("change", { bubbles: true }));
    const name = canvas.getByLabelText("Full name");
    await userEvent.clear(name);
    await userEvent.type(name, "Al{Enter}{Enter}");
    await userEvent.dblClick(canvas.getByRole("button", { name: "Save" }));
    await expect(await canvas.findByText("Sending…")).toBeInTheDocument();
    await expect(canvas.getByRole("button", { name: "Save" })).toHaveFocus();
    await expect(sent).toHaveBeenCalledOnce();
    answer("refused");
    await expect(await canvas.findByText(NAME_REFUSED)).toBeVisible();
    await expect(name).toHaveValue("Al");

    await userEvent.type(name, "an");
    // By the button: `userEvent` breaks React when a field just typed in is removed with the focus.
    await userEvent.click(canvas.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(2));
    await expect(sent.mock.lastCall![0]).toContain('filename="me.png"');
    await expect(sent.mock.lastCall![0]).toContain("Alan");
    answer("accepted");
    await waitFor(() =>
      expect(canvas.queryByLabelText("Full name")).toBeNull(),
    );
  },
};

/** Saved twice with the same text: each is told, on the toast still open, and a render in between tells nothing. */
export const SavingTheProfileTwice: Story = {
  ...profileByHand,
  beforeEach: ({ msw }) =>
    answeredByHand(
      msw,
      "put",
      "/settings/profile",
      SettingsPage,
      settings,
      {},
      PROFILE_SAVED,
    ),
  async play({ canvas, userEvent }) {
    for (const times of [1, 2]) {
      await userEvent.click(canvas.getByRole("button", { name: "Edit" }));
      await userEvent.type(canvas.getByLabelText("Full name"), "{Enter}");
      await waitFor(() => expect(sent).toHaveBeenCalledTimes(times));
      await expect(screen.queryByText("×2")).toBeNull();
      answer("accepted");
      await expect(await screen.findByText(PROFILE_SAVED)).toBeInTheDocument();
      await waitFor(() =>
        expect(canvas.queryByLabelText("Full name")).toBeNull(),
      );
    }
    await expect(await screen.findByText("×2")).toBeInTheDocument();
  },
};

/** No answer: told once, by a toast, with what was typed and the keyboard where they were. */
export const SavingTheProfileWithoutAnAnswer: Story = {
  ...profileByHand,
  async play({ canvas, userEvent }) {
    await userEvent.click(canvas.getByRole("button", { name: "Edit" }));
    const name = canvas.getByLabelText("Full name");
    await userEvent.type(name, " II{Enter}");
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    answer("no answer");
    await toldNoAnswer();
    await expect(name).toHaveFocus();
    await expect((name as HTMLInputElement).value).toMatch(/ II$/);
  },
};

/** The new token's form, answered by the story, when it says so. */
const tokenByHand = {
  beforeEach: ({ msw }: { msw: Msw }) =>
    answeredByHand(msw, "post", "/settings/tokens", SettingsPage, settings, {
      name: "The name field is invalid",
    }),
  render: () => page("admin", { tokens: TOKENS }),
} satisfies Story;

/** Sent once, with the keyboard left in the field; accepted, the dialog closes. */
export const CreatingAToken: Story = {
  ...tokenByHand,
  async play({ canvas, userEvent }) {
    await userEvent.click(canvas.getByRole("button", { name: "Create token" }));
    const name = await screen.findByRole("textbox");
    await waitFor(() => expect(name).toHaveFocus());
    await userEvent.keyboard("CI{Enter}{Enter}");
    await expect(await screen.findByText("Sending…")).toBeInTheDocument();
    await expect(sent).toHaveBeenCalledOnce();
    await expect(name).toHaveFocus();
    answer("refused");
    // The dialog may still be fading in.
    await waitFor(() =>
      expect(screen.getByText("The name field is invalid")).toBeVisible(),
    );
    await expect(name).toHaveValue("CI");

    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(2));
    answer("accepted");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  },
};

/** The new token's form, answered at once by the story that says when, with the visits counted. */
const tokenOnItsWayOut = {
  ...tokenByHand,
  beforeEach({ msw }: { msw: Msw }) {
    const stop = tokenByHand.beforeEach({ msw });
    const stopCounting = countVisits();
    return () => {
      stopCounting();
      stop();
    };
  },
} satisfies Story;

/** Saved before the second press, by mouse or by keyboard: the dialog is leaving, and one token is made. */
export const CreatingATokenOnce: Story = {
  ...tokenOnItsWayOut,
  async play({ canvas, userEvent }) {
    const opener = canvas.getByRole("button", { name: "Create token" });
    const presses = [
      ["mouse", "mouse"],
      ["Enter", "Enter"],
      ["mouse", "Enter"],
    ];
    for (const [index, [first, second]] of presses.entries()) {
      await userEvent.click(opener);
      const name = await screen.findByRole("textbox");
      await waitFor(() => expect(name).toHaveFocus());
      await expect(name).toHaveValue("");
      await userEvent.keyboard("CI");
      const add = screen.getByRole("button", { name: "Add" });
      const exit = holdExit();
      const box = add.getBoundingClientRect();
      if (first === "mouse") await userEvent.click(add);
      else await userEvent.keyboard("{Enter}");
      await waitFor(() => expect(sent).toHaveBeenCalledTimes(index + 1));
      answer("accepted");
      await exit.held();

      if (second === "mouse") await clickAt(userEvent, box);
      else await userEvent.keyboard("{Enter}");
      await expect(visited).toHaveBeenCalledTimes(index + 1);
      await exit.end();
      await waitFor(() => expect(opener).toHaveFocus());
      await expect(sent).toHaveBeenCalledTimes(index + 1);
    }
  },
};

/** Cancelled, "Add" is still in view and makes nothing. Opened again, it does. */
export const AddingATokenAfterCancelling: Story = {
  ...tokenOnItsWayOut,
  async play({ canvas, userEvent }) {
    const opener = canvas.getByRole("button", { name: "Create token" });
    await userEvent.click(opener);
    await userEvent.type(await screen.findByRole("textbox"), "CI");
    const box = screen
      .getByRole("button", { name: "Add" })
      .getBoundingClientRect();
    const exit = holdExit();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await exit.held();
    await clickAt(userEvent, box);
    await userEvent.keyboard("{Enter}");
    await expect(visited).not.toHaveBeenCalled();
    await exit.end();

    await userEvent.click(opener);
    await userEvent.type(await screen.findByRole("textbox"), "CI{Enter}");
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    answer("accepted");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  },
};

/** Every way out gives the keyboard back to the button that opened it, for the token and for the help. */
export const ClosingWithTheKeyboard: Story = {
  beforeEach({ msw }) {
    msw.use(...helpRoutes(SIGNED_IN.admin.helpArticles));
  },
  render: () => page("admin", { tokens: TOKENS }),
  async play({ canvas, userEvent }) {
    const closes = async (opener: HTMLElement, ways: string[]) => {
      for (const way of ways) {
        opener.focus();
        await userEvent.keyboard("{Enter}");
        const dialog = await screen.findByRole("dialog");
        await waitFor(() =>
          expect(dialog).toContainElement(
            document.activeElement as HTMLElement,
          ),
        );
        if (way !== "Escape")
          within(dialog).getByRole("button", { name: way }).focus();
        await userEvent.keyboard(way === "Escape" ? "{Escape}" : "{Enter}");
        await waitFor(() => expect(dialog).not.toBeInTheDocument());
        await waitFor(() => expect(opener).toHaveFocus());
      }
    };
    const token = canvas.getByRole("button", { name: "Create token" });
    const help = canvas.getAllByRole("button", {
      name: "Help for this screen",
    })[0];
    await closes(token, ["Escape", "Cancel", "Close"]);
    await closes(help, ["Escape", "Close"]);
  },
};

/** The same when nothing is animated: gone at once, there is no exit to wait for. */
export const ClosingWithTheKeyboardAndNoAnimation: Story = {
  ...ClosingWithTheKeyboard,
  beforeEach({ msw }) {
    msw.use(...helpRoutes(SIGNED_IN.admin.helpArticles));
    return withoutAnimations();
  },
};

/** An article with nothing to focus in it, longer than a phone: opened, read to the end and closed by keyboard. */
export const ReadingTheHelpOnAPhone: Story = {
  ...ON_A_PHONE,
  render: () => page("admin", { tokens: TOKENS }),
  async play({ canvas }) {
    // Only the tests can press the browser's keys.
    if (import.meta.env.MODE !== "test") return;
    const opener = canvas.getAllByRole("button", {
      name: "Help for this screen",
    })[2];
    opener.focus();
    await pressKey("{Enter}");
    // The focus is there while the article loads, and stays when it arrives.
    const article = await screen.findByRole("region", {
      name: "Linked accounts",
    });
    await expect(article).toHaveFocus();
    await expect(article.querySelector("a, button")).toBeNull();

    await pressKey("{ArrowDown}");
    await waitFor(() => expect(article.scrollTop).toBeGreaterThan(0));
    await pressKey("{End}");
    const end = article.scrollHeight - article.clientHeight;
    await expect(end).toBeGreaterThan(0);
    await waitFor(() =>
      expect(Math.abs(article.scrollTop - end)).toBeLessThan(1),
    );

    const panel = within(screen.getByRole("dialog"));
    await pressKey("{Tab}");
    await expect(
      panel.getByRole("link", { name: "Open the page" }),
    ).toHaveFocus();
    await pressKey("{Tab}");
    await expect(panel.getByRole("button", { name: "Close" })).toHaveFocus();
    await pressKey("{Tab}");
    await expect(article).toHaveFocus();
    await pressKey("{Escape}");
    await waitFor(() => expect(article).not.toBeInTheDocument());
    await waitFor(() => expect(opener).toHaveFocus());
  },
};

/** No answer: adding again would make a second token, so nothing is sent by itself. It closes without asking. */
export const CreatingATokenWithoutAnAnswer: Story = {
  ...tokenByHand,
  async play({ canvas, userEvent }) {
    await userEvent.click(canvas.getByRole("button", { name: "Create token" }));
    const name = await screen.findByRole("textbox");
    await waitFor(() => expect(name).toHaveFocus());
    await userEvent.keyboard("CI{Enter}");
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    answer("no answer");
    await toldNoAnswer();
    await expect(name).toHaveValue("CI");

    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await expect(screen.queryByRole("alertdialog")).toBeNull();
  },
};

const WRONG_PASSWORD = "This is not your current password.";

/** The password form, answered by the story, when it says so. */
const passwordByHand = {
  beforeEach: ({ msw }: { msw: Msw }) =>
    answeredByHand(msw, "put", "/settings/password", SettingsPage, settings, {
      currentPassword: WRONG_PASSWORD,
    }),
  render: () => page("admin", { tokens: TOKENS }),
} satisfies Story;

const passwordFields = (
  canvas: Parameters<NonNullable<Story["play"]>>[0]["canvas"],
) =>
  ["Current password", "New password", "Confirm password"].map((label) =>
    canvas.getByLabelText<HTMLInputElement>(label),
  );

/** Sent once. Refused, the three are cleared and the confirmation waits again; saved, it closes. */
export const SavingThePassword: Story = {
  ...passwordByHand,
  async play(context) {
    const { canvas, userEvent } = context;
    await openPasswordForm(context);
    await userEvent.dblClick(canvas.getByRole("button", { name: "Save" }));
    await expect(await canvas.findByText("Sending…")).toBeInTheDocument();
    await expect(canvas.getByRole("button", { name: "Save" })).toHaveFocus();
    await expect(sent).toHaveBeenCalledOnce();
    answer("refused");
    await expect(await canvas.findByText(WRONG_PASSWORD)).toBeVisible();
    const fields = passwordFields(canvas);
    for (const field of fields) await expect(field).toHaveValue("");
    await expect(fields[2]).toBeDisabled();

    await userEvent.type(fields[0], "old-password");
    await userEvent.type(fields[1], "new-password-2");
    await userEvent.type(fields[2], "new-password-2");
    await userEvent.click(canvas.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(2));
    answer("accepted");
    await waitFor(() =>
      expect(canvas.queryByLabelText("Current password")).toBeNull(),
    );
  },
};

/** No answer: it may have been changed, and then the old one is refused. Told once; nothing is sent by itself. */
export const SavingThePasswordWithoutAnAnswer: Story = {
  ...passwordByHand,
  async play(context) {
    const { canvas, userEvent } = context;
    await openPasswordForm(context);
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    answer("no answer");
    await toldNoAnswer();

    // Only credentials: closing asks nothing, and takes them away.
    await userEvent.keyboard("{Escape}");
    await expect(screen.queryByRole("alertdialog")).toBeNull();
    await userEvent.click(
      canvas.getByRole("button", { name: "Change password" }),
    );
    for (const field of passwordFields(canvas))
      await expect(field).toHaveValue("");
  },
};

/** A status and no page did not judge what was typed: it stays, masked, to be sent again or read. Only closing takes it away. */
export const SavingThePasswordNotJudged: Story = {
  ...passwordByHand,
  async play(context) {
    const { canvas, userEvent } = context;
    await openPasswordForm(context);
    const typed = passwordFields(canvas).map((field) => field.value);
    let tries = 0;
    for (const status of [403, 419, 429, 500]) {
      tries += 1;
      await userEvent.click(canvas.getByRole("button", { name: "Save" }));
      await waitFor(() => expect(sent).toHaveBeenCalledTimes(tries));
      answer(status);
      await waitFor(() => expect(toasted).toHaveBeenCalledTimes(tries));
      const fields = passwordFields(canvas);
      await expect(fields.map((field) => field.value)).toEqual(typed);
      for (const field of fields)
        await expect(field).toHaveAttribute("type", "password");
    }
    await userEvent.click(canvas.getByRole("button", { name: "Cancel" }));
    await userEvent.click(
      canvas.getByRole("button", { name: "Change password" }),
    );
    for (const field of passwordFields(canvas))
      await expect(field).toHaveValue("");
  },
};

/** One linked account, or none, its confirmation answered by the story. */
function identityByHand(linked: boolean): Story {
  const identities = linked ? LINKED : [{ provider: "google", linkedAt: null }];
  return {
    beforeEach: ({ msw }) =>
      answeredByHand(
        msw,
        linked ? "delete" : "post",
        "/settings/identities/google",
        SettingsPage,
        () => ({ ...options("user", { identities }), url: "/settings" }),
        { currentPassword: WRONG_PASSWORD },
      ),
    render: () => page("user", { identities }),
  };
}

/** Asks to link or unlink, with the password, and gets no answer. */
async function confirmWithoutAnAnswer(
  { canvas, userEvent }: Parameters<NonNullable<Story["play"]>>[0],
  action: string,
) {
  await userEvent.click(canvas.getByRole("button", { name: action }));
  await userEvent.type(canvas.getByLabelText("Current password"), "a-guess");
  await userEvent.dblClick(canvas.getByRole("button", { name: action }));
  await expect(await canvas.findByText("Sending…")).toBeInTheDocument();
  await expect(sent).toHaveBeenCalledOnce();
  answer("no answer");
  await toldNoAnswer();
}

/** No answer to unlinking: it may be done, with the sessions closed. */
export const UnlinkingWithoutAnAnswer: Story = {
  ...identityByHand(true),
  async play(context) {
    await confirmWithoutAnAnswer(context, "Unlink Google");
  },
};

/** No answer to linking: nothing was linked, because Google was never asked. */
export const LinkingWithoutAnAnswer: Story = {
  ...identityByHand(false),
  async play(context) {
    await confirmWithoutAnAnswer(context, "Link Google");
  },
};

/** Revoking a token, through every answer; given up, the keyboard is back on its button. */
export const DeletingAToken: Story = {
  beforeEach: ({ msw }) =>
    answeredByHand(
      msw,
      "delete",
      `/settings/tokens/${TOKENS[0].id}`,
      SettingsPage,
      settings,
      "This token cannot be deleted.",
    ),
  render: () => page("admin", { tokens: TOKENS }),
  async play({ canvas, userEvent }) {
    const trigger = canvas.getAllByRole("button", { name: "Delete" })[0];
    await userEvent.click(trigger);
    await screen.findByRole("alertdialog");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(trigger).toHaveFocus());
    await userEvent.click(trigger);
    await deletes(userEvent, "Delete", TOKENS[0].name);
  },
};

/** Closed while it runs, for the answer may never come: that cancels nothing and sends nothing again, and the result comes in a toast. */
export const ClosingWhileATokenIsDeleted: Story = {
  beforeEach: ({ msw }) =>
    answeredByHand(
      msw,
      "delete",
      `/settings/tokens/${TOKENS[0].id}`,
      SettingsPage,
      settings,
      {},
      "Token deleted",
    ),
  render: () => page("admin", { tokens: TOKENS }),
  async play({ canvas, userEvent }) {
    const triggers = canvas.getAllByRole("button", { name: "Delete" });
    const open = async (index: number) => {
      await userEvent.click(triggers[index]);
      return within(await screen.findByRole("alertdialog"));
    };
    const confirm = async (dialog: ReturnType<typeof within>) => {
      await userEvent.type(dialog.getByRole("textbox"), TOKENS[0].name);
      await userEvent.click(dialog.getByRole("button", { name: "Delete" }));
    };
    const closed = () =>
      waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());

    // No answer after it was closed: with no dialog to tell it, the toast does.
    let dialog = await open(0);
    await confirm(dialog);
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    await userEvent.click(dialog.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(triggers[0]).toHaveFocus());
    answer("no answer");
    await waitFor(() => expect(toasted).toHaveBeenCalledOnce());

    // Opened again while it runs, it is still that request, and closes with it.
    dialog = await open(0);
    await expect(dialog.queryByText("The server did not answer")).toBeNull();
    await confirm(dialog);
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(2));
    await userEvent.keyboard("{Escape}");
    await closed();
    dialog = await open(0);
    await confirm(dialog);
    await expect(await dialog.findByText("Sending…")).toBeInTheDocument();
    await aWhile();
    await expect(sent).toHaveBeenCalledTimes(2);
    answer("accepted");
    await closed();
    await waitFor(() =>
      expect(screen.getByText("Token deleted")).toBeVisible(),
    );

    // Another token's dialog is not closed by the answer to this one.
    dialog = await open(0);
    await confirm(dialog);
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(3));
    await userEvent.keyboard("{Escape}");
    await closed();
    dialog = await open(1);
    await expect(dialog.queryByText("Sending…")).toBeNull();
    answer("accepted");
    await aWhile();
    await waitFor(() => expect(dialog.getByRole("textbox")).toBeVisible());
  },
};

/** Going back to one's own account: once however often it is pressed, and the bar tells when no answer came. */
export const ReturningFromAnImpersonation: Story = {
  beforeEach: ({ msw }) =>
    answeredByHand(
      msw,
      "delete",
      "/users/impersonate",
      SettingsPage,
      settings,
      {},
    ),
  render: () =>
    page("user", {}, { impersonation: { returnTo: "Grace Hopper" } }),
  async play({ canvas, userEvent }) {
    const back = canvas.getByRole("button", { name: "Return as Grace Hopper" });
    await userEvent.dblClick(back);
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    answer("no answer");
    await expect(
      await canvas.findByText(/this bar goes away once you are back/),
    ).toBeVisible();
    await aWhile();
    await expect(sent).toHaveBeenCalledOnce();
    await expect(toasted).not.toHaveBeenCalled();
  },
};
