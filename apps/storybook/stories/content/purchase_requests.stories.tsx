import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, waitFor } from "storybook/test";

import { inertiaPage } from "../../src/inertia_page";
import { ON_A_PHONE, walk } from "../../src/keyboard_focus";
import RequestsScreen from "./purchase_requests_screen";

const meta = {
  title: "Content/Purchase requests",
  render: () =>
    inertiaPage(RequestsScreen, {
      component: "example/requests",
      url: "/requests",
      props: {},
    }),
  parameters: {
    docs: {
      description: {
        component:
          "Consulting records: every request, whatever its situation. The work that waits for one person is another screen: Journeys / Decide purchase requests. A whole screen put together from the pieces, for a job the kit does not have: a notice with its link, related numbers in one `MetricStrip`, a list with tabs, search and filters, amounts aligned right (`numeric`), a form in a dialog and a destructive confirmation. Copy the composition, not the subject.",
      },
    },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const openForm: Story["play"] = async ({ canvas, userEvent }) => {
  await userEvent.click(
    await canvas.findByRole("button", { name: /New request|Novo pedido/ }),
  );
  await userEvent.click(
    await screen.findByRole("button", { name: /Send request|Enviar pedido/ }),
  );
  await expect(
    screen.getByLabelText(/Estimated amount|Valor estimado/),
  ).toHaveAccessibleDescription(/above zero|acima de zero/);
};

const openConfirmation: Story["play"] = async ({ canvas, userEvent }) => {
  const [menu] = await canvas.findAllByRole("button", {
    name: /Actions for|Ações de/,
  });
  await userEvent.click(menu);
  await userEvent.click(
    await screen.findByRole("menuitem", {
      name: /Delete request|Excluir pedido/,
    }),
  );
  await waitFor(() => expect(screen.getByRole("alertdialog")).toBeVisible());
};

export const Default: Story = {};

/** On a phone what takes the focus stops above the tab bar. */
export const ByKeyboardOnAPhone: Story = {
  ...ON_A_PHONE,
  async play({ canvas }) {
    // Only the tests can press the browser's Tab.
    if (import.meta.env.MODE !== "test") return;
    const tabBar = canvas.getByRole("navigation", { name: "Main navigation" });
    const { stops, ...covered } = await walk(tabBar);
    await expect(stops.length).toBeGreaterThan(10);
    await expect(covered).toEqual({ hidden: [], cut: [] });
  },
};

/** The amount refused: the error takes the place of the hint, under its field. */
export const FormRefused: Story = { play: openForm };

export const Confirmation: Story = { play: openConfirmation };
