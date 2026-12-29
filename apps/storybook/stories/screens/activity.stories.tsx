import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ComponentProps } from "react";
import { expect, screen, waitFor, within } from "storybook/test";

import { AUDIT_EVENT_KEYS } from "@web/app/auth/enums/audit_event";
import ActivityPage from "@web/app/users/ui/pages/activity";

import { helpRoutes } from "../../src/help_server";
import { inertiaPage, SIGNED_IN } from "../../src/inertia_page";
import {
  ON_A_PHONE,
  pictureOf,
  pressKey,
  strongChange,
} from "../../src/keyboard_focus";

type Row = ComponentProps<typeof ActivityPage>["audits"]["data"][number];

const ADA = { id: 1, fullName: "Ada Lovelace", email: "ada@example.com" };
const ORIGIN = { ipAddress: "192.0.2.10", userAgent: "Mozilla/5.0" };

const ROWS: Row[] = [
  {
    id: 3,
    createdAt: "2026-11-20T14:32:00.000Z",
    event: "updated",
    auditableType: "User",
    auditableId: 12,
    actor: ADA,
    impersonatedBy: null,
    ...ORIGIN,
    url: "/users/12",
    changes: [{ field: "fullName", old: "Grace Murray", new: "Grace Hopper" }],
  },
  {
    id: 2,
    createdAt: "2026-11-20T09:05:00.000Z",
    event: "updated",
    auditableType: "User",
    auditableId: 3,
    actor: { id: 3, fullName: "Alan Turing", email: "alan@example.com" },
    impersonatedBy: { id: 1, name: "Ada Lovelace" },
    ...ORIGIN,
    url: "/settings/profile",
    changes: [{ field: "locale", old: null, new: "pt" }],
  },
  {
    id: 1,
    createdAt: "2026-11-19T18:40:00.000Z",
    event: "deleted",
    auditableType: "User",
    auditableId: 9,
    actor: null,
    impersonatedBy: null,
    ipAddress: null,
    userAgent: null,
    url: null,
    changes: [],
  },
];

const LONG: Row[] = [
  {
    id: 5,
    createdAt: "2026-11-21T10:15:00.000Z",
    event: "updated",
    auditableType: "User",
    auditableId: 101,
    actor: {
      id: 101,
      fullName: "Maria Aparecida dos Santos Albuquerque de Vasconcelos e Silva",
      email: "maria.aparecida@example.com",
    },
    impersonatedBy: {
      id: 102,
      name: "maria.aparecida.albuquerque.vasconcelos@departamento.example.com",
    },
    ...ORIGIN,
    url: "/users/101?q=maria%20aparecida%20albuquerque&roles[]=user&perPage=50&page=3",
    changes: [
      {
        field: "email",
        old: "maria.aparecida.dos.santos.albuquerque@departamento.example.com",
        new: "maria.aparecida.dos.santos.vasconcelos@departamento.example.com",
      },
      { field: "fullName", old: "Maria Aparecida", new: "Maria Vasconcelos" },
      { field: "locale", old: "en", new: "pt" },
    ],
  },
  {
    id: 4,
    createdAt: "2026-11-21T09:00:00.000Z",
    event: "role_capabilities_changed",
    auditableType: "Role",
    auditableId: 7,
    actor: { id: 103, fullName: null, email: "a".repeat(58) + "@example.com" },
    impersonatedBy: null,
    ...ORIGIN,
    url: "/roles/7",
    changes: [
      {
        field: "capabilities",
        old: '["users.view_list"]',
        new: JSON.stringify(
          Array.from({ length: 20 }, (_, n) => `area_${n}.manage`),
        ),
      },
    ],
  },
];

function activity(data: Row[]) {
  return () =>
    inertiaPage(ActivityPage, {
      component: "users/activity",
      url: "/users/activity",
      as: "admin",
      props: {
        audits: {
          data,
          metadata: {
            total: data.length,
            perPage: 10,
            currentPage: 1,
            lastPage: 1,
            firstPage: 1,
          },
        },
        events: AUDIT_EVENT_KEYS,
        actor: null,
        event: null,
      },
    });
}

const meta = {
  beforeEach({ msw }) {
    msw.use(...helpRoutes(SIGNED_IN.admin.helpArticles));
  },
  title: "Screens/Activity",
  parameters: {
    docs: {
      description: {
        component:
          "The real page: who did what, when and from where. Read only: a row shows the start of a long value and its button opens the whole event.",
      },
    },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const Trail: Story = { render: activity(ROWS) };

/** Long names, addresses and values wrap: the table never scrolls sideways, at any width. */
export const LongText: Story = {
  render: activity([...LONG, ...ROWS]),
  async play({ canvasElement }) {
    const box = canvasElement.querySelector("[data-slot=table-container]")!;
    await expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth);
  },
};

/** The whole event, opened and closed by keyboard: every field, with its value uncut. */
export const Details: Story = {
  render: activity([...LONG, ...ROWS]),
  async play({ canvas, userEvent }) {
    const open = canvas.getAllByRole("button", { name: "See details" })[1];
    open.focus();
    await userEvent.keyboard("{Enter}");
    const panel = await screen.findByRole("dialog", { name: "Details" });
    const value = within(panel).getByText(/area_19\.manage/);
    await expect(value.scrollHeight).toBeLessThanOrEqual(value.clientHeight);
    await userEvent.keyboard("{Escape}");
    // The keyboard is back once the panel has slid out, which takes frames, not a time.
    await Promise.all(panel.getAnimations().map(({ finished }) => finished));
    await waitFor(() => expect(open).toHaveFocus());
    await userEvent.click(open);
    await waitFor(() =>
      expect(screen.getByRole("dialog", { name: "Details" })).toBeVisible(),
    );
  },
};

/** On a phone the event does not fit: the keyboard reaches what scrolls, sees it there and reads to the end. */
export const DetailsByKeyboardOnAPhone: Story = {
  ...ON_A_PHONE,
  render: activity([...LONG, ...ROWS]),
  async play({ canvas }) {
    // Only the tests can press the browser's keys.
    if (import.meta.env.MODE !== "test") return;
    canvas.getAllByRole("button", { name: "See details" })[1].focus();
    await pressKey("{Enter}");
    const panel = await screen.findByRole("dialog", { name: "Details" });
    await Promise.all(panel.getAnimations().map(({ finished }) => finished));
    const event = within(panel).getByRole("region", { name: "Details" });
    const close = within(panel).getByRole("button", { name: "Close" });
    const end = event.scrollHeight - event.clientHeight;
    await expect(end).toBeGreaterThan(0);
    await expect(event).toHaveFocus();

    await pressKey("{Tab}");
    await expect(close).toHaveFocus();
    const atRest = await pictureOf(event);
    await pressKey("{Tab}");
    await expect(event).toHaveFocus();
    // A line of one pixel around it, at 3:1 over what was there.
    await expect(strongChange(atRest, await pictureOf(event))).toBeGreaterThan(
      2 * (event.offsetWidth + event.offsetHeight),
    );

    await pressKey("{ArrowDown}");
    await waitFor(() => expect(event.scrollTop).toBeGreaterThan(0));
    await pressKey("{End}");
    await waitFor(() =>
      expect(Math.abs(event.scrollTop - end)).toBeLessThan(1),
    );
  },
};
