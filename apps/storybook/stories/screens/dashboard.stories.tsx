import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";

import DashboardPage from "@web/app/analytics/ui/pages/dashboard";
import { PERIOD_STEPS, type Period } from "@web/app/analytics/enums/period";

import { inertiaPage, inertiaRoute } from "../../src/inertia_page";

const LAST_DAY = Date.UTC(2026, 11, 20);
const DAY = 24 * 60 * 60 * 1000;

/** A day per point, ending on the same date whenever the board is opened. */
function series(from: number, to: number, days: number) {
  return Array.from({ length: days }, (_, i) => ({
    date: new Date(LAST_DAY - (days - 1 - i) * DAY).toISOString().slice(0, 10),
    value: Math.round(
      from + ((to - from) * i) / (days - 1) + Math.sin(i * 1.7) * from * 0.02,
    ),
  }));
}

type Changes = { revenue: number; users: number; subs: number; churn: number };

const GOOD: Changes = { revenue: 12.5, users: 3.2, subs: 8.1, churn: -0.4 };
const BAD: Changes = { revenue: -6.3, users: 0, subs: -2.4, churn: 0.9 };

function dashboard(period: Period, changes: Changes) {
  const days = PERIOD_STEPS[period];
  const revenue = series(15000, 18420, days);
  const signups = series(40, 110, days);
  const trend = (from: number, to: number) =>
    series(from, to, days).map((point) => point.value);

  return {
    component: "analytics/dashboard",
    as: "user" as const,
    props: {
      period,
      revenue: {
        revenue: {
          value: 18420,
          change: changes.revenue,
          goodWhen: "up" as const,
          trend: trend(15000, 18420),
          format: "currency" as const,
        },
        chart: revenue,
      },
      users: {
        activeUsers: {
          value: 1284,
          change: changes.users,
          goodWhen: "up" as const,
          trend: trend(1150, 1284),
          format: "number" as const,
        },
        signupsChart: signups,
      },
      subscriptions: {
        subscriptions: {
          value: 312,
          change: changes.subs,
          goodWhen: "up" as const,
          trend: trend(280, 312),
          format: "number" as const,
        },
        churn: {
          value: 2.4,
          change: changes.churn,
          goodWhen: "down" as const,
          trend: trend(310, 240),
          format: "percent" as const,
        },
      },
    },
  };
}

function story(period: Period, changes: Changes): Story {
  return {
    beforeEach({ msw }) {
      msw.use(
        inertiaRoute("/dashboard", DashboardPage, (query) =>
          dashboard((query.get("period") as Period | null) ?? "30d", changes),
        ),
      );
    },
    render: () =>
      inertiaPage(DashboardPage, {
        url: "/dashboard",
        ...dashboard(period, changes),
      }),
  };
}

const meta = {
  title: "Screens/Dashboard",
  parameters: {
    docs: {
      description: {
        component:
          "Few numbers, each with its change. The arrow says which way the number went; the colour and the word say whether that is good, which the metric decides: a falling churn is an improvement.",
      },
    },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

/** Churn fell, and that is good news. */
export const Improving = story("30d", GOOD);

/** Revenue fell, churn rose, and one number did not move. */
export const Worsening = story("30d", BAD);

/** Ninety days, picked in the header: the axis names the months. */
export const NinetyDays: Story = {
  ...story("30d", GOOD),
  async play({ canvas, userEvent }) {
    await expect(
      canvas.getByRole("heading", { name: "Overview" }),
    ).toBeVisible();
    await userEvent.click(canvas.getByRole("radio", { name: "90D" }));
    await waitFor(() =>
      expect(canvas.getByRole("radio", { name: "90D" })).toBeChecked(),
    );
    // Three months on the axis, not the position of each point.
    await waitFor(() =>
      expect(canvas.getAllByText("Nov").length).toBeGreaterThan(0),
    );
  },
};
