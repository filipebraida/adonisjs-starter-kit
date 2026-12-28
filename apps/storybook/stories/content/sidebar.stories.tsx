import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  Building2,
  ChartNoAxesColumn,
  Inbox,
  ListChecks,
  Settings,
  Shield,
  Users,
  Wallet,
} from "lucide-react";
import { expect, waitFor } from "storybook/test";

import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@workspace/ui/components/sidebar";

import type { NavMainItem } from "@web/app/core/ui/app/navigation_types";
import { AppSidebar } from "@web/app/core/ui/components/app_sidebar";

import { inertiaPage } from "../../src/inertia_page";

const PURCHASING = {
  title: "Purchasing",
  items: [
    { title: "To decide", url: "/approvals", icon: ListChecks },
    { title: "Requests", url: "/requests", icon: Inbox },
    { title: "Suppliers", url: "/suppliers", icon: Building2 },
  ],
};

const GROUPS: NavMainItem[] = [
  PURCHASING,
  {
    title: "Budget and planning of the academic units",
    items: [
      { title: "Budget", url: "/budget", icon: Wallet },
      {
        title: "Consolidated reports of the last five years",
        url: "/reports",
        icon: ChartNoAxesColumn,
      },
    ],
  },
  {
    title: "Administration",
    items: [
      { title: "Users", url: "/users", icon: Users },
      { title: "Roles", url: "/roles", icon: Shield },
      { title: "Settings", url: "/settings", icon: Settings },
    ],
  },
];

function Shell({ items }: { items: NavMainItem[] }) {
  return (
    <SidebarProvider className="h-svh min-h-0 overflow-hidden contain-layout">
      <AppSidebar navMain={items} variant="inset" collapsible="icon" />
      <SidebarInset className="overflow-hidden">
        <header className="flex h-16 items-center border-b px-6">
          <SidebarTrigger />
        </header>
        <p className="p-6 text-sm">
          The content takes the room the sidebar leaves, and gives it back.
        </p>
      </SidebarInset>
    </SidebarProvider>
  );
}

// The groups carry icons, which a page's props cannot: they reach the shell on their own.
const page = (items: NavMainItem[]) =>
  inertiaPage(() => <Shell items={items} />, {
    component: "board/sidebar",
    url: "/requests",
    as: "admin",
    props: {},
  });

const meta = {
  title: "Content/Sidebar",
  parameters: {
    docs: {
      description: {
        component:
          "Collapsed, each icon stays on its line: who learned where a page is still finds it there. The headings fade and keep their room, which also tells the groups apart.",
      },
    },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const OneGroup: Story = { render: () => page([PURCHASING]) };

export const SeveralGroups: Story = {
  render: () => page(GROUPS),
  async play({ canvas, canvasElement, userEvent }) {
    const lines = () =>
      [
        ...canvasElement.querySelectorAll(
          '[data-slot="sidebar-menu-button"] :is(svg, img)',
        ),
      ].map((icon) => icon.getBoundingClientRect().top);
    const sidebar = canvasElement.querySelector('[data-slot="sidebar"]')!;
    const settled = () =>
      waitFor(() =>
        expect(sidebar.getAnimations({ subtree: true })).toHaveLength(0),
      );
    const toggle = canvas.getByRole("button", { name: "Toggle Sidebar" });
    const expanded = lines();

    await userEvent.click(toggle);
    await expect(sidebar).toHaveAttribute("data-state", "collapsed");
    await expect(lines()).toEqual(expanded);
    await settled();
    await expect(lines()).toEqual(expanded);

    await userEvent.dblClick(toggle);
    await userEvent.click(toggle);
    await settled();
    await expect(sidebar).toHaveAttribute("data-state", "expanded");
    await expect(lines()).toEqual(expanded);
    await expect(toggle).toHaveFocus();
  },
};
