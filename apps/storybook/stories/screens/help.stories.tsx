import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, waitFor, within } from "storybook/test";

import { Button } from "@workspace/ui/components/button";

import { HelpPanel } from "@web/app/help/ui/components/help/help_panel";
import HelpIndexPage from "@web/app/help/ui/pages/help/index";
import HelpShowPage from "@web/app/help/ui/pages/help/show";

import {
  helpArticle,
  helpNavigation,
  helpRoutes,
  helpSpaces,
} from "../../src/help_server";
import { inertiaPage, SIGNED_IN } from "../../src/inertia_page";
import { ON_A_PHONE, pressKey } from "../../src/keyboard_focus";

const meta = {
  title: "Screens/Help",
  parameters: {
    docs: {
      description: {
        component:
          "The global help, with the app's real articles: the spaces a person may read, and an article laid out as documentation. Links to other pages do not navigate on the board.",
      },
    },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

type As = keyof typeof SIGNED_IN;

/** The article; its drawer and pictures are answered, links to other pages are not. */
function article(as: As, space: string, slug: string): Story {
  const readable = SIGNED_IN[as].helpArticles;
  return {
    beforeEach({ msw }) {
      msw.use(...helpRoutes(readable));
    },
    render: () =>
      inertiaPage(HelpShowPage, {
        component: "help/help/show",
        url: `/help/${space}/${slug}`,
        as,
        props: {
          ...helpArticle(space, slug, readable, "en"),
          navigation: helpNavigation(space, readable, "en"),
        },
      }),
  };
}

/** Everything an administrator may read. */
export const Index: Story = {
  render: () =>
    inertiaPage(HelpIndexPage, {
      component: "help/help/index",
      url: "/help",
      props: { spaces: helpSpaces(SIGNED_IN.admin.helpArticles, "en") },
    }),
};

/** Nothing the person may read: a project whose every article needs a capability. */
export const IndexEmpty: Story = {
  render: () =>
    inertiaPage(HelpIndexPage, {
      component: "help/help/index",
      url: "/help",
      as: "user",
      props: { spaces: [] },
    }),
};

/** The invitation diagram, an alert and a picture. */
export const ArticleWithDiagram: Story = {
  ...article("admin", "administration", "users"),
  async play({ canvas, canvasElement }) {
    // The library loads after the page, and on a busy machine takes longer than a query waits.
    await waitFor(
      () =>
        expect(
          canvasElement.querySelector(
            "[data-mermaid=drawn], [data-mermaid=failed]",
          ),
        ).toBeInTheDocument(),
      { timeout: 10_000 },
    );
    await canvas.findByRole("img", { name: "The path of an invitation" });
  },
};

/** Shown large and closed, a picture gives the keyboard back to itself. */
export const ClosingAPicture: Story = {
  ...ArticleWithDiagram,
  async play({ canvas, userEvent }) {
    const [picture] = await canvas.findAllByRole("button", {
      name: "Open the picture",
    });
    picture.focus();
    await userEvent.keyboard("{Enter}");
    const dialog = await screen.findByRole("dialog");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await waitFor(() => expect(picture).toHaveFocus());
  },
};

/** A plain user reads only their account's articles; API tokens are not among them. */
export const ArticleAsUser = article("user", "account", "password");

/** The drawer opens at the section asked for, with the keyboard on the article; the picture in it comes next, then the footer. */
export const PanelAtASection: Story = {
  ...ON_A_PHONE,
  beforeEach: ArticleWithDiagram.beforeEach,
  render: () =>
    inertiaPage(
      () => (
        <HelpPanel
          space="administration"
          article="users"
          section="editing-deleting-and-impersonating"
        >
          <Button className="m-4">Help</Button>
        </HelpPanel>
      ),
      { component: "help/help/panel", url: "/users", props: {} },
    ),
  async play({ canvas }) {
    // Only the tests can press the browser's keys.
    if (import.meta.env.MODE !== "test") return;
    const opener = await canvas.findByRole("button", { name: "Help" });
    opener.focus();
    await pressKey("{Enter}");
    const article = await screen.findByRole("region", { name: "Users" });
    const heading = within(article).getByRole("heading", {
      name: "Editing, deleting and impersonating",
    });
    await expect(article).toHaveFocus();
    await waitFor(() => expect(article.scrollTop).toBeGreaterThan(0));
    const { top, bottom } = article.getBoundingClientRect();
    await expect(heading.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      top,
    );
    await expect(heading.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      bottom,
    );

    await pressKey("{Tab}");
    await expect(
      within(article).getByRole("button", { name: "Open the picture" }),
    ).toHaveFocus();
    await pressKey("{Tab}");
    await expect(
      screen.getByRole("link", { name: "Open the page" }),
    ).toHaveFocus();
    await pressKey("{Escape}");
    await waitFor(() => expect(article).not.toBeInTheDocument());
    await waitFor(() => expect(opener).toHaveFocus());
  },
};
