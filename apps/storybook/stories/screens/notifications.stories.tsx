import type { Meta, StoryObj } from "@storybook/react-vite";
import { delay, http, HttpResponse } from "msw";
import { toast } from "adonis-inertia-notifications/react";
import { expect, screen, waitFor, within } from "storybook/test";

import NotificationsPage from "@web/app/notifications/ui/pages/index";

import { inertiaPage } from "../../src/inertia_page";

const now = Date.now();
const HOUR = 3_600_000;
// The page groups by the local day of `new Date()`. An item meant for "Today"
// (under 24 hours old) never moves before today's midnight, and one meant for
// "Yesterday" (24 to 48 hours old) never leaves yesterday, so the groups do
// not depend on the hour the stories run at; the order is kept by a few ms.
const midnight = new Date(now).setHours(0, 0, 0, 0);
const createdAtOf = (hoursAgo: number) => {
  const at = now - hoursAgo * HOUR;
  if (hoursAgo < 24)
    return Math.min(now, Math.max(at, midnight + (24 - hoursAgo)));
  if (hoursAgo < 48)
    return Math.min(
      midnight - (48 - hoursAgo),
      Math.max(at, midnight - 24 * HOUR),
    );
  return at;
};

/** An action that leaves a result on the item once it ran ("Accept" → "Approved"). */
const APPROVE = {
  label: "Approve",
  url: null,
  method: "get" as const,
  data: null,
  external: false,
  newTab: false,
  // The app handles it in the browser; dispatching it is its success.
  event: "requests:approve",
  payload: null,
  preserveScroll: true,
  preserveState: null,
  only: null,
  keepOpen: false,
  altText: null,
  result: "Approved",
};

type Actor = { name: string; avatar: string | null };

type ItemOptions = {
  body?: string;
  url?: string;
  read?: boolean;
  hoursAgo?: number;
  category?: "account" | "team";
  actions?: (typeof APPROVE)[];
  /** The thread (`group()`), what a mute applies to. */
  group?: string;
  muted?: boolean;
  /** Snoozed until this many hours from now. */
  snoozedFor?: number;
  /** Newest first; more than shown when `actorCount` is larger (a collapsed item). */
  actors?: Actor[];
  actorCount?: number;
  result?: {
    action: number | null;
    message: string | null;
    completedAt: string;
  };
};

/** An inbox item as `GET /_notifications` answers it. */
function item(id: string, title: string, options: ItemOptions = {}) {
  const createdAt = new Date(createdAtOf(options.hoursAgo ?? 1)).toISOString();
  const category = options.category ?? null;
  const actors = options.actors ?? [];
  const actorCount = options.actorCount ?? actors.length;
  return {
    id,
    type: "UserWelcomeNotification",
    category,
    group: options.group ?? null,
    title,
    body: options.body ?? null,
    icon: null,
    image: null,
    url: options.url ?? null,
    actions: options.actions ?? [],
    actor: actors[0] ?? null,
    toast: null,
    meta: {},
    // The kit's Team tab is the team category.
    tabs: category === "team" ? ["team"] : [],
    readAt: options.read ? createdAt : null,
    seenAt: options.read ? createdAt : null,
    archivedAt: null as string | null,
    result: options.result ?? null,
    createdAt,
    snoozedUntil:
      options.snoozedFor === undefined
        ? null
        : new Date(now + options.snoozedFor * HOUR).toISOString(),
    muted: options.muted ?? false,
    actors,
    actorCount,
    total: Math.max(actorCount, 1),
  };
}

/** Snoozed until a time still to come: out of the inbox lists and counts, in the Snoozed tab. */
const isSnoozed = (one: Item) =>
  one.snoozedUntil !== null && Date.parse(one.snoozedUntil) > Date.now();

type Item = ReturnType<typeof item>;

const NOTIFICATIONS: Item[] = [
  item("6", "Welcome to the workspace", {
    body: "Set your password to sign in.",
    url: "/settings",
    category: "team",
  }),
  item("5", "Grace asked to join the team", {
    body: "Approve the request to give her access.",
    category: "team",
    actions: [APPROVE],
    hoursAgo: 2,
  }),
  item("4", "Alan asked to join the team", {
    category: "team",
    actions: [APPROVE],
    result: {
      action: 0,
      message: "Approved",
      completedAt: new Date(createdAtOf(3)).toISOString(),
    },
    read: true,
    hoursAgo: 3,
  }),
  item("3", "Your password was changed", { category: "account", hoursAgo: 5 }),
  item("2", "Your role changed to Manager", {
    category: "account",
    read: true,
    hoursAgo: 30,
  }),
  item(
    "1",
    "A very long title that keeps going to show how the row wraps when the text does not fit on one line",
    {
      body: "And a body that is long as well, so that the second line wraps too.",
      read: true,
      hoursAgo: 80,
    },
  ),
];

/** A pause that ends this many hours from now, as the server stores it. */
const pausedFor = (hours: number) => new Date(now + hours * HOUR).toISOString();

/** A copy per story: the fake server changes the items it holds. */
const fresh = () => NOTIFICATIONS.map((one) => ({ ...one }));

/** The pause the fake server holds: a story with one turns pausing on. */
type Pause = { until: string | null };

function countsOf(items: Item[], pause?: Pause) {
  const unread = items.filter(
    (one) => !one.readAt && !one.archivedAt && !isSnoozed(one),
  );
  const of = (category: string) =>
    unread.filter((one) => one.category === category).length;
  return {
    unread: unread.length,
    unseen: unread.filter((one) => !one.seenAt).length,
    at: Date.now(),
    categories: { account: of("account"), team: of("team") },
    tabs: { team: of("team") },
    ...(pause && { pausedUntil: pause.until }),
  };
}

/** What the inbox middleware shares for these items: the kit's categories and its Team tab. */
function inboxProp(items: Item[], pause?: Pause) {
  const counts = countsOf(items, pause);
  return {
    url: "/_notifications",
    channel: null,
    identity: "storybook",
    allowedActions: [
      "read",
      "unread",
      "seen",
      "archive",
      "unarchive",
      "delete",
      "complete",
      "snooze",
      "unsnooze",
      "mute",
      "unmute",
    ],
    counts,
    latestIds: items.map(({ id }) => id),
    revision: "r1",
    categories: [
      { key: "account", label: "Account", unread: counts.categories.account },
      { key: "team", label: "Team", unread: counts.categories.team },
    ],
    categoryFilter: true,
    filterCategories: [
      { key: "account", label: "Account", unread: counts.categories.account },
      { key: "team", label: "Team", unread: counts.categories.team },
    ],
    tabs: [{ key: "team", label: "Team", unread: counts.tabs.team }],
    selectable: true,
    ...(pause && { pause: { presets: [30, 60, 120, "tomorrow" as const] } }),
  };
}

/**
 * The package's inbox routes over these items, as the server answers them:
 * the list by filter, tab and category, and the changes the bell and the
 * page make (kept, so a reload shows them).
 */
function inbox(items: Item[], pause?: Pause) {
  const stamp = () => new Date().toISOString();
  const apply = (ids: string[], change: (one: Item) => void) => {
    for (const one of items) if (ids.includes(one.id)) change(one);
  };
  const answer = (action: string, ids: string[]) =>
    HttpResponse.json({
      change: { action, ids },
      counts: countsOf(items, pause),
    });
  // A mute is by thread: every item of the group, as the server answers it.
  const mute = (id: string, muted: boolean) => {
    const group = items.find((one) => one.id === id)?.group ?? null;
    if (group === null) return new HttpResponse(null, { status: 404 });
    for (const one of items) if (one.group === group) one.muted = muted;
    return HttpResponse.json({
      change: { action: muted ? "mute" : "unmute", ids: [], group },
      counts: countsOf(items, pause),
    });
  };
  const snooze = (ids: string[], until: string) =>
    apply(ids, (one) => (one.snoozedUntil = until));
  const CHANGES: Record<string, (one: Item) => void> = {
    read: (one) => (one.readAt ??= stamp()),
    unread: (one) => (one.readAt = null),
    seen: (one) => (one.seenAt ??= stamp()),
    archive: (one) => (one.archivedAt = stamp()),
    unarchive: (one) => (one.archivedAt = null),
    unsnooze: (one) => (one.snoozedUntil = null),
  };
  return [
    http.get("/_notifications", ({ request }) => {
      const query = new URL(request.url).searchParams;
      const filter = query.get("filter") ?? "all";
      const tab = query.get("tab");
      const category = query.get("category");
      const listed = items.filter(
        (one) =>
          (filter === "archived" ? !!one.archivedAt : !one.archivedAt) &&
          (filter === "snoozed"
            ? isSnoozed(one)
            : filter === "archived" || !isSnoozed(one)) &&
          (filter !== "unread" || !one.readAt) &&
          (!tab || one.tabs.includes(tab)) &&
          (!category || one.category === category),
      );
      return HttpResponse.json({
        items: listed,
        nextCursor: null,
        counts: countsOf(items, pause),
      });
    }),
    http.get("/_notifications/counts", () =>
      HttpResponse.json({ counts: countsOf(items, pause) }),
    ),
    http.post("/_notifications/pause", async ({ request }) => {
      const { until } = (await request.json()) as { until: string };
      if (pause) pause.until = until;
      return answer("pause", []);
    }),
    http.post("/_notifications/resume", () => {
      if (pause) pause.until = null;
      return answer("resume", []);
    }),
    http.post("/_notifications/seen/items", async ({ request }) => {
      const { ids } = (await request.json()) as { ids: string[] };
      apply(ids, CHANGES.seen);
      return answer("seen", ids);
    }),
    http.post("/_notifications/batch", async ({ request }) => {
      const { action, ids, until } = (await request.json()) as {
        action: string;
        ids: string[];
        until?: string;
      };
      if (action === "snooze" && until) snooze(ids, until);
      else apply(ids, CHANGES[action] ?? (() => {}));
      return answer(action, ids);
    }),
    http.post("/_notifications/:id/complete", ({ params }) => {
      const id = String(params.id);
      apply([id], (one) => {
        one.result = { action: 0, message: "Approved", completedAt: stamp() };
        one.readAt ??= stamp();
      });
      return answer("complete", [id]);
    }),
    http.post("/_notifications/:id/snooze", async ({ params, request }) => {
      const id = String(params.id);
      const { until } = (await request.json()) as { until: string };
      snooze([id], until);
      return answer("snooze", [id]);
    }),
    http.post("/_notifications/:id/mute", ({ params }) =>
      mute(String(params.id), true),
    ),
    http.post("/_notifications/:id/unmute", ({ params }) =>
      mute(String(params.id), false),
    ),
    http.post("/_notifications/:id/:action", ({ params }) => {
      const id = String(params.id);
      const action = String(params.action);
      apply([id], CHANGES[action] ?? (() => {}));
      return answer(action, [id]);
    }),
    http.post("/_notifications/:action", ({ params }) => {
      const action = String(params.action);
      const ids = items.map(({ id }) => id);
      apply(ids, CHANGES[action] ?? (() => {}));
      return answer(action, ids);
    }),
  ];
}

/** The page as `inbox.page()` renders it: the scope of the url and its first page of items. */
function pageOf(items: Item[], url = "/notifications", pause?: Pause) {
  const query = new URL(url, "http://kit").searchParams;
  const asked = query.get("filter");
  const filter = asked === "unread" || asked === "snoozed" ? asked : "all";
  const tab = query.get("tab");
  const listed = items.filter(
    (one) =>
      !one.archivedAt &&
      (filter === "snoozed") === isSnoozed(one) &&
      (filter !== "unread" || !one.readAt) &&
      (!tab || one.tabs.includes(tab)),
  );
  return {
    url,
    component: "notifications/index",
    inbox: inboxProp(items, pause),
    props: {
      filter,
      tab,
      category: null,
      notifications: { data: listed },
      nextCursor: null,
      revision: "r1",
    },
  } as const;
}

const list = (canvasElement: HTMLElement) =>
  within(canvasElement.querySelector<HTMLElement>("[data-inbox-page]")!);
/** A tab of the page (a link; the category chip of the same name is one too). */
const tabOf = (canvasElement: HTMLElement, key: string) =>
  canvasElement.querySelector<HTMLAnchorElement>(
    `[data-inbox-page] [data-inbox-tab="${key}"]`,
  )!;
const rowOf = (title: HTMLElement) =>
  title.closest<HTMLElement>("[data-inbox-item]")!;

async function openBell(
  canvas: ReturnType<typeof within>,
  userEvent: { click: (el: Element) => Promise<void> },
) {
  await userEvent.click(
    await canvas.findByRole("button", { name: /^Notifications/ }),
  );
  return within(await screen.findByRole("dialog"));
}

/** The panel fades in (`@starting-style`): visible once its entry ran. */
const shows = (element: HTMLElement) =>
  waitFor(() => expect(element).toBeVisible());

const meta = {
  title: "Screens/Notifications",
  parameters: {
    viewport: {
      options: {
        tablet: {
          name: "Tablet",
          styles: { width: "768px", height: "1024px" },
          type: "tablet",
        },
      },
    },
    docs: {
      description: {
        component:
          "The bell (`<NotificationCenter>` in the layouts) and the whole inbox (`<NotificationList>` on `/notifications`), from adonis-inertia-notifications: tabs (All, Unread, Archived and the kit's Team tab), category chips, day groups, selection, and actions that leave a result. The first page comes with the page (`inbox.page()`); the rest from the notifications client, answered here by a fake inbox server.",
      },
    },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

/** The page in its tabs: the server's first page grouped by day; a tab switches in place. */
export const Inbox: Story = {
  beforeEach({ msw }) {
    msw.use(...inbox(fresh()));
  },
  render: () => inertiaPage(NotificationsPage, pageOf(fresh())),
  async play({ canvasElement, userEvent }) {
    const page = list(canvasElement);
    await expect(await page.findByText("Today")).toBeVisible();
    await expect(page.getByText("Yesterday")).toBeVisible();
    await expect(
      rowOf(page.getByText("Alan asked to join the team")),
    ).toHaveTextContent("Approved");

    await userEvent.click(tabOf(canvasElement, "unread"));
    await waitFor(() =>
      expect(page.queryByText("Your role changed to Manager")).toBeNull(),
    );
    await expect(
      await page.findByText("Your password was changed"),
    ).toBeVisible();

    await userEvent.click(tabOf(canvasElement, "team"));
    await waitFor(() =>
      expect(page.queryByText("Your password was changed")).toBeNull(),
    );
    await expect(
      await page.findByText("Grace asked to join the team"),
    ).toBeVisible();
  },
};

/** Opened on the unread ones: the url's tab is the current one from the first paint. */
export const UnreadTab: Story = {
  beforeEach({ msw }) {
    msw.use(...inbox(fresh()));
  },
  render: () =>
    inertiaPage(
      NotificationsPage,
      pageOf(fresh(), "/notifications?filter=unread"),
    ),
  async play({ canvasElement }) {
    const page = list(canvasElement);
    await expect(tabOf(canvasElement, "unread")).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(page.queryByText("Your role changed to Manager")).toBeNull();
  },
};

/** The kit's configured tab, the team category. */
export const TeamTab: Story = {
  beforeEach({ msw }) {
    msw.use(...inbox(fresh()));
  },
  render: () =>
    inertiaPage(NotificationsPage, pageOf(fresh(), "/notifications?tab=team")),
  async play({ canvasElement }) {
    const page = list(canvasElement);
    await expect(tabOf(canvasElement, "team")).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(page.queryByText("Your password was changed")).toBeNull();
  },
};

export const Empty: Story = {
  beforeEach({ msw }) {
    msw.use(...inbox([]));
  },
  render: () => inertiaPage(NotificationsPage, pageOf([])),
  async play({ canvas }) {
    await expect(
      await canvas.findByText("You have no notifications."),
    ).toBeVisible();
  },
};

/** A tab whose first answer has not come yet: the spinner, never the empty state. */
export const Loading: Story = {
  beforeEach({ msw }) {
    msw.use(http.get("/_notifications", () => delay("infinite")));
  },
  render: () => inertiaPage(NotificationsPage, pageOf(fresh())),
  async play({ canvasElement, userEvent }) {
    const page = list(canvasElement);
    await userEvent.click(tabOf(canvasElement, "archived"));
    await expect(await page.findByRole("status")).toBeInTheDocument();
    await expect(
      page.queryByText("You have no archived notifications."),
    ).toBeNull();
  },
};

/** A tab that fails to load: the error says so, and "Try again" loads it. */
export const LoadFailed: Story = {
  beforeEach({ msw }) {
    let attempts = 0;
    msw.use(
      http.get("/_notifications", ({ request }) => {
        const archived =
          new URL(request.url).searchParams.get("filter") === "archived";
        if (archived) attempts += 1;
        if (archived && attempts === 1) {
          return new HttpResponse(null, { status: 500 });
        }
        return HttpResponse.json({
          items: [],
          nextCursor: null,
          counts: countsOf(NOTIFICATIONS),
        });
      }),
    );
  },
  render: () => inertiaPage(NotificationsPage, pageOf(fresh())),
  async play({ canvasElement, userEvent }) {
    const page = list(canvasElement);
    await userEvent.click(tabOf(canvasElement, "archived"));
    await expect(
      await page.findByText("The notifications could not be loaded."),
    ).toBeVisible();
    await userEvent.click(page.getByRole("button", { name: "Try again" }));
    await expect(
      await page.findByText("You have no archived notifications."),
    ).toBeVisible();
  },
};

/** An action that declares a result: once it ran, the row shows "Approved" in its place. */
export const ActionWithResult: Story = {
  beforeEach({ msw }) {
    msw.use(...inbox(fresh()));
  },
  render: () => inertiaPage(NotificationsPage, pageOf(fresh())),
  async play({ canvasElement, userEvent }) {
    const page = list(canvasElement);
    const row = rowOf(page.getByText("Grace asked to join the team"));
    await userEvent.click(within(row).getByRole("button", { name: "Approve" }));
    await waitFor(() => expect(row).toHaveTextContent("Approved"));
    await expect(
      within(row).queryByRole("button", { name: "Approve" }),
    ).toBeNull();
  },
};

// Whether the fake server answers the page after the first one (NextPageFails).
let nextPageUp = false;

/** The next page fails to load: the rows stay with the message, and "Try again" brings it. */
export const NextPageFails: Story = {
  beforeEach({ msw }) {
    nextPageUp = false;
    const items = fresh();
    msw.use(
      http.get("/_notifications", ({ request }) => {
        const first = !new URL(request.url).searchParams.has("cursor");
        if (!first && !nextPageUp)
          return new HttpResponse(null, { status: 500 });
        return HttpResponse.json({
          items: first
            ? items
            : [
                item("0", "An older notification", {
                  hoursAgo: 30,
                  read: true,
                }),
              ],
          nextCursor: first ? "1" : null,
          counts: countsOf(items),
        });
      }),
      ...inbox(items),
    );
  },
  render: () => {
    const page = pageOf(fresh());
    return inertiaPage(NotificationsPage, {
      ...page,
      props: { ...page.props, nextCursor: "1" },
    });
  },
  async play({ canvasElement, userEvent }) {
    const page = list(canvasElement);
    // The end of the list is in view: the next page is asked for, and fails.
    await shows(
      await page.findByText("The notifications could not be loaded."),
    );
    await expect(page.getByText("Welcome to the workspace")).toBeVisible();
    nextPageUp = true;
    await userEvent.click(page.getByRole("button", { name: "Try again" }));
    await shows(await page.findByText("An older notification"));
    await expect(page.getByText("Welcome to the workspace")).toBeVisible();
    await waitFor(() =>
      expect(
        page.queryByText("The notifications could not be loaded."),
      ).toBeNull(),
    );
  },
};

/** The bell in the header, closed: its name says how many are new. */
export const BellClosed: Story = {
  beforeEach({ msw }) {
    msw.use(...inbox(fresh()));
  },
  render: () => inertiaPage(NotificationsPage, pageOf(fresh())),
  async play({ canvas }) {
    await expect(
      await canvas.findByRole("button", { name: "Notifications, 3 new" }),
    ).toBeVisible();
  },
};

/** The bell open: its own tabs and chips (the page keeps its tab), the actions of each row. */
export const BellOpen: Story = {
  beforeEach({ msw }) {
    msw.use(...inbox(fresh()));
  },
  render: () => inertiaPage(NotificationsPage, pageOf(fresh())),
  async play({ canvas, userEvent }) {
    const panel = await openBell(canvas, userEvent);
    await shows(await panel.findByText("Grace asked to join the team"));
    await shows(panel.getByRole("tab", { name: /^Team/ }));

    await userEvent.click(panel.getByRole("button", { name: /^Account/ }));
    await waitFor(() =>
      expect(panel.queryByText("Grace asked to join the team")).toBeNull(),
    );
    await shows(await panel.findByText("Your password was changed"));
  },
};

/** A toast that shows at the top stays above the open bell's tabs. */
export const BellOpenUnderAToast: Story = {
  ...BellClosed,
  globals: { viewport: { value: "tablet" } },
  async play({ canvas, userEvent }) {
    toast.error("The page has expired", { duration: null });
    const panel = await openBell(canvas, userEvent);
    const tab = await panel.findByRole("tab", { name: /^All/ });
    const shown = await panel.findByText("The page has expired", {
      selector: "li *",
    });
    await waitFor(() =>
      expect(
        shown.closest("li")!.getBoundingClientRect().bottom,
      ).toBeLessThanOrEqual(tab.getBoundingClientRect().top),
    );
  },
};

/** Batch selection in the bell: two rows selected, archived together. */
export const BatchSelection: Story = {
  beforeEach({ msw }) {
    msw.use(...inbox(fresh()));
  },
  render: () => inertiaPage(NotificationsPage, pageOf(fresh())),
  async play({ canvas, userEvent }) {
    const panel = await openBell(canvas, userEvent);
    await userEvent.click(
      await panel.findByRole("checkbox", {
        name: "Select: Your password was changed",
      }),
    );
    await userEvent.click(
      panel.getByRole("checkbox", {
        name: "Select: Your role changed to Manager",
      }),
    );
    await shows(panel.getByText("2 selected"));
    await userEvent.click(
      panel.getByRole("button", { name: "Archive selected" }),
    );
    await waitFor(() =>
      expect(panel.queryByText("Your password was changed")).toBeNull(),
    );
    await expect(panel.queryByText("Your role changed to Manager")).toBeNull();
  },
};

/** The bell with nothing to show. */
export const BellEmpty: Story = {
  beforeEach({ msw }) {
    msw.use(...inbox([]));
  },
  render: () => inertiaPage(NotificationsPage, pageOf([])),
  async play({ canvas, userEvent }) {
    const panel = await openBell(canvas, userEvent);
    await shows(await panel.findByText("You have no notifications."));
  },
};

/** The bell while its list loads. */
export const BellLoading: Story = {
  beforeEach({ msw }) {
    msw.use(http.get("/_notifications", () => delay("infinite")));
  },
  render: () => inertiaPage(NotificationsPage, pageOf(fresh())),
  async play({ canvas, userEvent }) {
    const panel = await openBell(canvas, userEvent);
    await shows(
      (await panel.findAllByRole("status")).find((el) =>
        el.closest("[data-inbox-scroller]"),
      )!,
    );
  },
};

/** The bell's first load fails: the error, and "Try again" in place. */
export const BellError: Story = {
  beforeEach({ msw }) {
    msw.use(
      http.get(
        "/_notifications",
        () => new HttpResponse(null, { status: 500 }),
      ),
    );
  },
  render: () => inertiaPage(NotificationsPage, pageOf(fresh())),
  async play({ canvas, userEvent }) {
    const panel = await openBell(canvas, userEvent);
    await shows(
      await panel.findByText("The notifications could not be loaded."),
    );
    await shows(panel.getByRole("button", { name: "Try again" }));
  },
};

const AVATAR = (name: string) => ({ name, avatar: null });

/**
 * The lifecycle states: a snoozed item (in the Snoozed tab only), a muted
 * thread, and invitations collapsed into one row with their actors.
 */
const lifecycle = (): Item[] => [
  item("14", "New invitations to the team", {
    category: "team",
    group: "team:invitations",
    actors: ["Ana", "Bruno", "Carla", "Davi", "Eva"].map(AVATAR),
    actorCount: 5,
  }),
  item("13", "Grace and Alan joined the design team", {
    category: "team",
    group: "team:design",
    actors: ["Grace", "Alan"].map(AVATAR),
    hoursAgo: 2,
  }),
  item("12", "New reply on the roadmap discussion", {
    group: "discussion:roadmap",
    muted: true,
    hoursAgo: 3,
  }),
  item("11", "Review the quarterly report", {
    category: "account",
    hoursAgo: 4,
    snoozedFor: 20,
  }),
  ...fresh(),
];

/** Invitations collapsed into one row: the stacked avatars and "Ana and 4 others", "Grace and Alan". */
export const CollapsedActors: Story = {
  beforeEach({ msw }) {
    msw.use(...inbox(lifecycle()));
  },
  render: () => inertiaPage(NotificationsPage, pageOf(lifecycle())),
  async play({ canvasElement }) {
    const page = list(canvasElement);
    const actorsOf = (row: HTMLElement) =>
      row.querySelector<HTMLElement>("[data-inbox-actors]")!;
    const five = rowOf(await page.findByText("New invitations to the team"));
    await expect(actorsOf(five)).toHaveTextContent("Ana and 4 others");
    // At most three avatars stacked.
    await expect(
      actorsOf(five).querySelectorAll(":scope > span > span"),
    ).toHaveLength(3);
    const two = rowOf(page.getByText("Grace and Alan joined the design team"));
    await expect(actorsOf(two)).toHaveTextContent("Grace and Alan");
  },
};

/** A muted thread: its note, and "Unmute thread" takes it back. */
export const MutedThread: Story = {
  beforeEach({ msw }) {
    msw.use(...inbox(lifecycle()));
  },
  render: () => inertiaPage(NotificationsPage, pageOf(lifecycle())),
  async play({ canvasElement, userEvent }) {
    const page = list(canvasElement);
    const row = rowOf(
      await page.findByText("New reply on the roadmap discussion"),
    );
    await expect(within(row).getByText("Thread muted")).toBeInTheDocument();
    await userEvent.click(
      within(row).getByRole("button", {
        name: "Unmute thread: New reply on the roadmap discussion",
      }),
    );
    await waitFor(() =>
      expect(within(row).queryByText("Thread muted")).toBeNull(),
    );
    await expect(
      within(row).getByRole("button", {
        name: "Mute thread: New reply on the roadmap discussion",
      }),
    ).toBeInTheDocument();
  },
};

/** The Snoozed tab: only the snoozed item, with "Snoozed until" in place of its time. */
export const SnoozedTab: Story = {
  beforeEach({ msw }) {
    msw.use(...inbox(lifecycle()));
  },
  render: () =>
    inertiaPage(
      NotificationsPage,
      pageOf(lifecycle(), "/notifications?filter=snoozed"),
    ),
  async play({ canvasElement }) {
    const page = list(canvasElement);
    await expect(tabOf(canvasElement, "snoozed")).toHaveAttribute(
      "aria-current",
      "page",
    );
    const row = rowOf(await page.findByText("Review the quarterly report"));
    await expect(within(row).getByText(/^Snoozed until /)).toBeVisible();
    await expect(page.queryByText("Welcome to the workspace")).toBeNull();
  },
};

/** The Snoozed tab with nothing snoozed. */
export const SnoozedTabEmpty: Story = {
  beforeEach({ msw }) {
    msw.use(...inbox(fresh()));
  },
  render: () =>
    inertiaPage(
      NotificationsPage,
      pageOf(fresh(), "/notifications?filter=snoozed"),
    ),
  async play({ canvasElement }) {
    await expect(
      await list(canvasElement).findByText(
        "You have no snoozed notifications.",
      ),
    ).toBeVisible();
  },
};

/** The snooze times open in a row; "Tomorrow" snoozes it, and it leaves the list. */
export const SnoozeTimes: Story = {
  beforeEach({ msw }) {
    msw.use(...inbox(fresh()));
  },
  render: () => inertiaPage(NotificationsPage, pageOf(fresh())),
  async play({ canvasElement, userEvent }) {
    const page = list(canvasElement);
    const title = "Your password was changed";
    const row = rowOf(await page.findByText(title));
    await userEvent.click(
      within(row).getByRole("button", { name: `Snooze: ${title}` }),
    );
    const times = within(row).getByRole("group", { name: "Snooze until" });
    // The first time takes the focus ("Later today" until 21:00, else "Tomorrow").
    await expect(within(times).getAllByRole("button")[0]).toHaveFocus();
    await userEvent.click(
      within(times).getByRole("button", { name: /^Tomorrow/ }),
    );
    await waitFor(() => expect(page.queryByText(title)).toBeNull());
  },
};

/** Paused for a week more (it cannot end while the story is open): the bell is struck through and says so; Resume ends it and the focus goes to the menu. */
export const Paused: Story = {
  beforeEach({ msw }) {
    msw.use(...inbox(fresh(), { until: pausedFor(7 * 24) }));
  },
  render: () =>
    inertiaPage(
      NotificationsPage,
      pageOf(fresh(), "/notifications", { until: pausedFor(7 * 24) }),
    ),
  async play({ canvasElement, canvas, userEvent }) {
    const bell = canvasElement.querySelector<HTMLElement>("[data-inbox-bell]")!;
    await expect(bell).toHaveAttribute("data-inbox-paused");
    await expect(
      canvas.getByRole("button", { name: /^Notifications, 3 new, paused$/ }),
    ).toBeVisible();
    const panel = await openBell(canvas, userEvent);
    await shows(await panel.findByText(/^Notifications paused until /));
    await userEvent.click(panel.getByRole("button", { name: "Resume" }));
    await waitFor(() =>
      expect(panel.queryByText(/^Notifications paused until /)).toBeNull(),
    );
    await expect(
      panel.getByRole("button", { name: "More actions" }),
    ).toHaveFocus();
    await waitFor(() => expect(bell).not.toHaveAttribute("data-inbox-paused"));
  },
};

/** The pause times in the bell's "More actions" menu; "For 1 hour" pauses. */
export const PauseFromTheMenu: Story = {
  beforeEach({ msw }) {
    msw.use(...inbox(fresh(), { until: null }));
  },
  render: () =>
    inertiaPage(
      NotificationsPage,
      pageOf(fresh(), "/notifications", { until: null }),
    ),
  async play({ canvasElement, canvas, userEvent }) {
    const panel = await openBell(canvas, userEvent);
    await userEvent.click(
      await panel.findByRole("button", { name: "More actions" }),
    );
    const times = within(
      await screen.findByRole("group", { name: "Pause notifications" }),
    );
    await expect(
      times.getAllByRole("menuitem").map((one) => one.dataset.inboxPauseOption),
    ).toEqual(["30", "60", "120", "tomorrow"]);
    await userEvent.click(times.getByRole("menuitem", { name: /^For 1 hour/ }));
    // The line, not the screen reader's live region that says the same.
    await waitFor(() =>
      expect(
        canvasElement.ownerDocument.querySelector("[data-inbox-paused-until]"),
      ).toHaveTextContent(/^Notifications paused until /),
    );
    await expect(
      canvasElement.querySelector("[data-inbox-bell]"),
    ).toHaveAttribute("data-inbox-paused");
  },
};
