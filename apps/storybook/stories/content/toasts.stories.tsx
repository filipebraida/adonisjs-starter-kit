import type { Meta, StoryObj } from "@storybook/react-vite";
import { Link, router } from "@inertiajs/react";
import {
  getNotificationsClient,
  toast,
  Toaster,
} from "adonis-inertia-notifications/react";
import { http, HttpResponse } from "msw";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";

import MorePage from "@web/app/core/ui/pages/more";
import CreateUserPage from "@web/app/users/ui/pages/create";

import { asInProduction, toldNoAnswer } from "../../src/form_server";
import { inertiaPage, inertiaRoute } from "../../src/inertia_page";

const meta = {
  title: "Content/Toasts",
  parameters: {
    viewport: {
      options: {
        phone: {
          name: "Phone",
          styles: { width: "360px", height: "640px" },
          type: "mobile",
        },
        narrow: {
          name: "Widest with a tab bar",
          styles: { width: "1023px", height: "768px" },
          type: "tablet",
        },
        desktop: {
          name: "Narrowest desktop",
          styles: { width: "1024px", height: "768px" },
          type: "desktop",
        },
      },
    },
    docs: {
      description: {
        component:
          "Feedback on what just happened is a toast from `adonis-inertia-notifications`: `toast.success(...)` in the browser, `ctx.toast` on the server (it survives a redirect). One `<Toaster>` at the app's root shows them on every page, above an open modal too: in the corner on a wide screen, below the header where the page has a tab bar at its foot. Errors, loading toasts and toasts with an action stay until dismissed; the rest leave on their own, paused while hovered or focused. `F8` reaches them from the keyboard.",
      },
    },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

/** The board's own Toaster, expanded, so every toast of a story is on screen at once. */
const board = () => (
  <Toaster
    name="board"
    position="top-center"
    expand
    visibleToasts={6}
    progress
  />
);
const onBoard = { toaster: "board", duration: null } as const;

/** The toast on screen with this title (screen readers hear its type before it: "Error: ..."). */
const findToast = (title: string) =>
  waitFor(() => {
    const toast = [
      ...document.querySelectorAll<HTMLElement>("li.notifications-toast"),
    ].find((li) => li.querySelector("p")?.textContent?.endsWith(title));
    if (!toast) throw new Error(`No toast "${title}"`);
    return toast;
  });

export const Types: Story = {
  beforeEach() {
    // One of each type: six, one more than the app shows at once.
    getNotificationsClient()?.toast?.configure({ limit: 6 });
    toast.default("Report exported", { ...onBoard, description: "default" });
    toast.info("Import in progress", {
      ...onBoard,
      description: "The list updates when it finishes.",
    });
    toast.success("Invitation sent", {
      ...onBoard,
      description: "Grace will get a link to set her password.",
    });
    toast.warning("Signed in as another user", {
      ...onBoard,
      description: "What you do is recorded as you, on their behalf.",
    });
    toast.error("The file could not be read", {
      ...onBoard,
      description: "Send a PNG or JPEG up to 1 MB.",
    });
    toast.loading("Saving…", onBoard);
  },
  render: board,
  async play() {
    for (const title of [
      "Report exported",
      "Import in progress",
      "Invitation sent",
      "Signed in as another user",
      "The file could not be read",
      "Saving…",
    ]) {
      const toast = await findToast(title);
      // It fades in (`@starting-style`): visible once the transition starts moving.
      await waitFor(() => expect(toast).toBeVisible());
    }
  },
};

/** The first action is the primary one. A GET action with a url is a link: a middle or modified click opens it the browser's way. */
export const WithActions: Story = {
  beforeEach() {
    toast.success("User deleted", {
      ...onBoard,
      description: "grace@example.com",
      action: { label: "Undo", onClick: () => {} },
    });
    toast.info("Your export is ready", {
      ...onBoard,
      actions: [
        { label: "Open settings", url: "/settings" },
        { label: "Later", onClick: () => {} },
      ],
    });
  },
  render: board,
  async play() {
    const link = await screen.findByRole("link", { name: "Open settings" });
    await expect(link).toHaveAttribute("href", "/settings");
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    const deleted = await findToast("User deleted");
    await waitFor(() => expect(deleted).not.toBeInTheDocument());
  },
};

/** `progress` (0 to 1) is a progress bar inside the toast; the Toaster's `progress` prop adds a countdown bar to timed toasts. */
export const WithProgress: Story = {
  beforeEach() {
    toast.loading("Uploading 2 of 5…", { ...onBoard, progress: 0.4 });
    toast.success("Profile saved", { toaster: "board", duration: 60_000 });
  },
  render: board,
  async play() {
    const bar = await screen.findByRole("progressbar", {
      name: "Uploading 2 of 5…",
    });
    await expect(bar).toHaveAttribute("aria-valuenow", "40");
  },
};

/** Up to three show in the collapsed stack, the newest in front; hovering it spreads them out. Beyond five they wait in a queue. */
export const Stack: Story = {
  beforeEach() {
    for (const n of [1, 2, 3, 4, 5, 6]) {
      toast.info(`Import ${n} finished`, { duration: null });
    }
  },
  render: () => <p className="p-6 text-sm">The stack is in the corner.</p>,
  async play() {
    // Five at most (the app's limit): the sixth waits in the queue.
    const newest = await findToast("Import 5 finished");
    const list = newest.closest("ol");
    await expect(list?.children).toHaveLength(5);
    const { right, bottom } = newest.getBoundingClientRect();
    await expect(right).toBeGreaterThan(window.innerWidth - 32);
    await expect(bottom).toBeGreaterThan(window.innerHeight - 32);
    await userEvent.hover(newest);
    await waitFor(() => expect(list).toHaveAttribute("data-expanded", "true"));
  },
};

/** `toast.promise` shows a loading toast and turns it into success or error in place. */
export const LoadingToSuccess: Story = {
  render: board,
  async play() {
    toast.promise(new Promise((resolve) => setTimeout(resolve, 600)), {
      loading: "Saving the report…",
      success: "Report saved",
    });
    const loading = await findToast("Saving the report…");
    await expect(loading).toHaveAttribute("data-type", "loading");
    await waitFor(() =>
      expect(loading).toHaveAttribute("data-type", "success"),
    );
    await expect(await findToast("Report saved")).toBe(loading);
  },
};

/** With `errorToasts` on (the app turns them on in production), a request that fails shows a toast in place of Inertia's error dialog. */
export const RequestError: Story = {
  beforeEach({ msw }) {
    msw.use(
      http.get("/reports", () => new HttpResponse("boom", { status: 500 })),
    );
    const client = getNotificationsClient();
    client?.configure({ errorToasts: true });
    return () => client?.configure({ errorToasts: false });
  },
  render: () =>
    inertiaPage(MorePage, {
      component: "core/more",
      url: "/more?area=app",
      props: { area: "app" },
    }),
  async play() {
    router.visit("/reports");
    const failed = await findToast("Something went wrong.");
    await expect(failed).toHaveAttribute("data-type", "error");
    await expect(document.querySelector("iframe")).toBeNull();
  },
};

function PrefetchingPage() {
  return (
    <main className="p-6">
      <Link href="/more" prefetch>
        More
      </Link>
    </main>
  );
}

const rejected = fn();

/** Pointed at without a connection, a link that prefetches still opens once it is back. */
export const PrefetchWithoutAConnection: Story = {
  beforeEach({ msw }) {
    msw.use(http.get("/more", () => HttpResponse.error()));
    // Inertia rejects a prefetch that fails, and a handler that returned `false`
    // to stop it would leave the link stuck. The play checks what was rejected.
    rejected.mockClear();
    const onRejection = ({ reason }: PromiseRejectionEvent) =>
      rejected(reason.code);
    window.addEventListener("unhandledrejection", onRejection);
    const restore = asInProduction();
    return () => {
      restore();
      window.removeEventListener("unhandledrejection", onRejection);
    };
  },
  render: () =>
    inertiaPage(PrefetchingPage, {
      component: "core/prefetching",
      url: "/prefetching",
      props: {},
      pages: { "core/more": MorePage },
    }),
  async play({ msw, userEvent }) {
    const link = await screen.findByRole("link", { name: "More" });
    await userEvent.hover(link);
    await toldNoAnswer();

    msw.use(
      inertiaRoute("/more", MorePage, () => ({
        component: "core/more",
        url: "/more?area=app",
        props: { area: "app" as const },
      })),
    );
    await userEvent.click(link);
    await screen.findByRole("navigation", { name: "Breadcrumb" });
    for (const [code] of rejected.mock.calls)
      await expect(code).toBe("ERR_NETWORK");
  },
};

const PROBLEM = "The page has expired";

/** On a phone, in the shell of `area`, with a toast that stays. */
const onAPhone = (
  area: "app" | "admin",
  extra: Partial<Parameters<typeof inertiaPage>[1]> = {},
): Story => ({
  globals: { viewport: { value: "phone" } },
  beforeEach() {
    toast.error(PROBLEM, { duration: null });
  },
  render: () =>
    inertiaPage(MorePage, {
      ...extra,
      component: "core/more",
      url: `/more?area=${area}`,
      props: { area },
    }),
  async play({ canvas, canvasElement }) {
    const toast = await findToast(PROBLEM);
    const header = canvasElement.querySelector("[data-shell-header]")!;
    // It slides in: 1rem under the header once it has arrived.
    await waitFor(() =>
      expect(toast.getBoundingClientRect().top).toBeCloseTo(
        header.getBoundingClientRect().bottom + 16,
        0,
      ),
    );
    const tabs = canvas.getByRole("navigation", { name: "Main navigation" });
    await expect(toast.getBoundingClientRect().bottom).toBeLessThan(
      tabs.getBoundingClientRect().top,
    );
  },
});

/** On a phone a toast shows below the header, and leaves the tab bar free. */
export const OnAPhone = onAPhone("app");

export const OnAPhoneInTheAdministration = onAPhone("admin");

/** The impersonation banner pushes the header down, and the toast with it. */
export const OnAPhoneWhileImpersonating = onAPhone("app", {
  impersonation: { returnTo: "Grace Hopper" },
});

/** The last width with a tab bar: the position and the room for the header change together. */
export const BelowTheDesktop: Story = {
  ...onAPhone("app"),
  globals: { viewport: { value: "narrow" } },
};

/** From here on the toasts are in the corner, and one that asks for the top gets no room for the header. */
export const OnADesktop: Story = {
  ...onAPhone("app"),
  globals: { viewport: { value: "desktop" } },
  async play() {
    toast.info("At the top", { position: "top-center", duration: null });
    const corner = await findToast(PROBLEM);
    const top = await findToast("At the top");
    await waitFor(() =>
      expect(top.getBoundingClientRect().top).toBeCloseTo(16, 0),
    );
    await waitFor(() =>
      expect(corner.getBoundingClientRect().bottom).toBeCloseTo(
        window.innerHeight - 16,
        0,
      ),
    );
  },
};

/** Over a modal the toast takes the top of the screen: the form does not move, and its buttons stay free. */
export const OnAPhoneOverAModal: Story = {
  globals: { viewport: { value: "phone" } },
  render: () =>
    inertiaPage(MorePage, {
      component: "core/more",
      url: "/more?area=admin",
      props: { area: "admin" },
      modal: {
        component: "users/create",
        Page: CreateUserPage,
        props: {
          institutionalRoles: [],
          canManageRoles: true,
          canGrantAdmin: true,
        },
      },
    }),
  async play() {
    const dialog = await screen.findByRole("dialog", { name: "Create User" });
    const settled = () =>
      Promise.all(
        dialog.getAnimations({ subtree: true }).map((one) => one.finished),
      );
    const form = within(dialog);
    const buttons = ["Cancel", "Add"].map((name) =>
      form.getByRole("button", { name }),
    );
    const places = () =>
      [form.getByRole("heading"), ...buttons].map(
        (element) => element.getBoundingClientRect().top,
      );
    await settled();
    const before = places();

    toast.error(PROBLEM, { duration: null });
    const shown = await findToast(PROBLEM);
    await waitFor(() =>
      expect(shown.getBoundingClientRect().top).toBeCloseTo(16, 0),
    );
    await expect(places()).toEqual(before);
    for (const button of buttons) {
      const { left, top, width, height } = button.getBoundingClientRect();
      const hit = document.elementFromPoint(left + width / 2, top + height / 2);
      await expect(button.contains(hit)).toBe(true);
    }

    await userEvent.click(within(shown).getByRole("button"));
    await waitFor(() => expect(shown).not.toBeInTheDocument());
    await expect(places()).toEqual(before);
  },
};
