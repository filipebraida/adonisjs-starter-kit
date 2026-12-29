import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, waitFor, within } from "storybook/test";

import MarketingPage from "@web/app/marketing/ui/pages/show";

import { clickAt, holdExit } from "../../src/closing";
import { inertiaPage } from "../../src/inertia_page";
import { pressEscape } from "../../src/press_escape";
import { applyMedia } from "../../src/reduced_motion";

const meta = {
  title: "Screens/Marketing",
  parameters: {
    docs: {
      description: {
        component:
          "The landing page, for who is not signed in. On a phone the links of the header are in a menu that covers the page: a `Sheet`, so the focus, Esc and a safe exit come with it.",
      },
    },
    viewport: {
      options: {
        phone: {
          name: "Phone",
          styles: { width: "360px", height: "640px" },
          type: "mobile",
        },
        desktop: {
          name: "Narrowest with the links in the header",
          styles: { width: "768px", height: "640px" },
          type: "desktop",
        },
      },
    },
  },
  globals: { viewport: { value: "phone" } },
  render: () =>
    inertiaPage(MarketingPage, {
      component: "marketing/show",
      url: "/",
      props: {},
    }),
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;
type Play = NonNullable<Story["play"]>;
type Context = Parameters<Play>[0];

const menuButton = ({ canvas }: Context) =>
  canvas.getByRole("button", { name: "Menu" });

/** The focus goes to Close, where the button was: a second Enter undoes the first. */
async function openByKeyboard(context: Context) {
  menuButton(context).focus();
  await context.userEvent.keyboard("{Enter}");
  const menu = await screen.findByRole("dialog", { name: "Menu" });
  await waitFor(() =>
    expect(within(menu).getByRole("button", { name: "Close" })).toHaveFocus(),
  );
  return menu;
}

const closed = () =>
  waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

/** Closed, the menu has nothing to stop at: Tab goes from the logo to its button, then to the page. */
export const OnAPhone: Story = {
  async play(context) {
    const { canvas, userEvent } = context;
    const button = menuButton(context);

    await userEvent.tab();
    await expect(
      canvas.getByRole("link", { name: /Starter Kit/ }),
    ).toHaveFocus();
    await userEvent.tab();
    await expect(button).toHaveFocus();
    await userEvent.tab();
    await expect(
      within(canvas.getByRole("main")).getByRole("link", {
        name: "Get Started",
      }),
    ).toHaveFocus();
    await expect(button).toHaveAttribute("aria-expanded", "false");
  },
};

/** Open, the keyboard stays in the menu, and its own button closes it. */
export const MenuOpen: Story = {
  async play(context) {
    const { userEvent } = context;
    const button = menuButton(context);
    const menu = await openByKeyboard(context);
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await expect(button).toHaveAttribute("aria-controls", menu.id);

    const close = within(menu).getByRole("button", { name: "Close" });
    for (const stop of [
      within(menu).getByRole("link", { name: "Get Started" }),
      within(menu).getByRole("link", { name: "Features" }),
      close,
    ]) {
      await userEvent.tab();
      await expect(stop).toHaveFocus();
    }

    await userEvent.click(close);
    await closed();
    await expect(button).toHaveFocus();
    await expect(button).toHaveAttribute("aria-expanded", "false");

    // The board is left with the menu open, to be seen.
    await openByKeyboard(context);
  },
};

export const ClosingTheMenuWithEscape: Story = {
  async play(context) {
    await openByKeyboard(context);
    await pressEscape();
    await closed();
    await expect(menuButton(context)).toHaveFocus();
  },
};

/**
 * Going to a section closes the menu and goes on from there: the focus is on the section,
 * and the next Tab on its first link. The board stands in for the browser's own jump
 * (`.storybook/preview.tsx`); what is tested is that the section takes the focus and
 * that the menu, once gone, does not take it back.
 */
export const GoingToASection: Story = {
  async play(context) {
    const { canvas, canvasElement, userEvent } = context;
    const menu = await openByKeyboard(context);
    await userEvent.tab();
    await userEvent.tab();
    await expect(
      within(menu).getByRole("link", { name: "Features" }),
    ).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await closed();

    const section = canvasElement.querySelector<HTMLElement>("#features")!;
    await expect(section).toHaveFocus();
    await expect(Math.abs(section.getBoundingClientRect().top)).toBeLessThan(2);

    await userEvent.tab();
    const next = canvas.getByRole("link", { name: "Explore Dashboard" });
    await expect(section).toContainElement(next);
    await expect(next).toHaveFocus();

    // Only that way out leaves the button: the next one gives the focus back.
    await openByKeyboard(context);
    await pressEscape();
    await closed();
    await expect(menuButton(context)).toHaveFocus();
  },
};

/** On its way out the menu takes no click and no key, and lets none through to the page. */
export const ActingOnTheMenuAsItLeaves: Story = {
  async play(context) {
    const { userEvent } = context;
    const menu = await openByKeyboard(context);
    const link = within(menu).getByRole("link", { name: "Get Started" });
    const followed: EventTarget[] = [];
    const onClick = (event: MouseEvent) => {
      const target = (event.target as Element).closest("a, button");
      if (target) followed.push(target);
    };
    const box = link.getBoundingClientRect();
    const exit = holdExit(menu);
    await pressEscape();
    await exit.held();

    window.addEventListener("click", onClick, true);
    try {
      await clickAt(userEvent, box);
      await userEvent.keyboard("{Enter}");
      await expect(followed).toEqual([]);
    } finally {
      window.removeEventListener("click", onClick, true);
    }
    await exit.end();
    await expect(menuButton(context)).toHaveFocus();
  },
};

/** The two buttons take a finger's 44px. */
export const MenuByTouch: Story = {
  async play(context) {
    const reach = (button: Element) => {
      const { left, top, width, height } = button.getBoundingClientRect();
      const x = left + width / 2;
      const y = top + height / 2;
      return [
        [x - 21, y],
        [x + 21, y],
        [x, y - 21],
        [x, y + 21],
      ].every(([atX, atY]) =>
        button.contains(document.elementFromPoint(atX, atY)),
      );
    };
    const restore = applyMedia("(pointer: coarse)");
    try {
      await expect(reach(menuButton(context))).toBe(true);
      const menu = await openByKeyboard(context);
      const close = within(menu).getByRole("button", { name: "Close" });
      await waitFor(() => expect(reach(close)).toBe(true));
    } finally {
      restore();
    }
  },
};

/** From here on the links are in the header, and there is no menu. */
export const OnADesktop: Story = {
  globals: { viewport: { value: "desktop" } },
  async play({ canvas }) {
    const header = within(canvas.getByRole("navigation"));
    await expect(header.getByRole("link", { name: "Features" })).toBeVisible();
    await expect(
      header.getByRole("link", { name: "Get Started" }),
    ).toBeVisible();
    await expect(
      canvas.queryByRole("button", { name: "Menu" }),
    ).not.toBeInTheDocument();
  },
};

/** Turning the phone to where the header has the links closes the menu, and turning it back does not open it. */
export const TurningThePhone: Story = {
  async play(context) {
    await openByKeyboard(context);
    // Only the tests can change the width of the screen.
    if (import.meta.env.MODE !== "test") return;
    const { page } = await import("vitest/browser");
    try {
      await page.viewport(844, 390);
      await closed();
      await expect(
        context.canvas.getByRole("link", { name: "Features" }),
      ).toBeVisible();
    } finally {
      await page.viewport(360, 640);
    }
    await waitFor(() => expect(menuButton(context)).toBeVisible());
    await expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  },
};

export const MenuInPortuguese: Story = {
  globals: { locale: "pt" },
  async play({ canvas, userEvent }) {
    await userEvent.click(canvas.getByRole("button", { name: "Menu" }));
    const menu = within(await screen.findByRole("dialog", { name: "Menu" }));
    await waitFor(() =>
      expect(menu.getByRole("link", { name: "Começar" })).toBeVisible(),
    );
    await expect(menu.getByRole("link", { name: "Recursos" })).toBeVisible();
    await expect(menu.getByRole("button", { name: "Fechar" })).toBeVisible();
  },
};

export const OnADesktopInPortuguese: Story = {
  globals: { viewport: { value: "desktop" }, locale: "pt" },
  async play({ canvas }) {
    const header = within(canvas.getByRole("navigation"));
    await expect(header.getByRole("link", { name: "Recursos" })).toBeVisible();
    await expect(header.getByRole("link", { name: "Começar" })).toBeVisible();
  },
};
