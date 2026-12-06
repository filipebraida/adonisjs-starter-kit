import type { Meta, StoryObj } from "@storybook/react-vite";
import { router } from "@inertiajs/react";
import {
  getNotificationsClient,
  initNotifications,
  toast,
  Toaster,
} from "adonis-inertia-notifications/react";
import { http, HttpResponse } from "msw";
import { expect, screen, userEvent, waitFor } from "storybook/test";

import MorePage from "@web/app/core/ui/pages/more";

import { inertiaPage } from "../../src/inertia_page";

const meta = {
  title: "Content/Toasts",
  parameters: {
    docs: {
      description: {
        component:
          "Feedback on what just happened is a toast from `adonis-inertia-notifications`: `toast.success(...)` in the browser, `ctx.toast` on the server (it survives a redirect). One `<Toaster>` at the app's root shows them on every page, above an open modal too. Errors, loading toasts and toasts with an action stay until dismissed; the rest leave on their own, paused while hovered or focused. `F8` reaches them from the keyboard.",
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
    getNotificationsClient()?.toast.configure({ limit: 6 });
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
    getNotificationsClient()?.destroy();
    const client = initNotifications({ errorToasts: true });
    return () => client.destroy();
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
