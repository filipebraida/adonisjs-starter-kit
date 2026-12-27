import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";

import LinkIdentityPage from "@web/app/auth/ui/pages/link_identity";

import { answer, answeredByHand, aWhile, sent } from "../../src/form_server";
import { inertiaPage, inertiaRoute } from "../../src/inertia_page";

const EMAIL = "grace.hopper@example.com";

const options = (
  state: { proof: "password" | "mail"; mailConfirmed?: boolean },
  extra = {},
) => ({
  component: "auth/link_identity",
  url: "/link-account",
  props: {
    provider: "google" as const,
    email: EMAIL,
    mailConfirmed: false,
    ...state,
  },
  ...extra,
});

const meta = {
  title: "Screens/Link identity",
  parameters: {
    docs: {
      description: {
        component:
          "Someone came back from a provider with the e-mail of an account that provider does not open yet. Nothing is linked until its owner proves it is theirs: with the password or, for an account without one, by the mailed link.",
      },
    },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithAPassword: Story = {
  render: () => inertiaPage(LinkIdentityPage, options({ proof: "password" })),
};

/** The refusal goes under the field, and what was typed is gone. */
export const WrongPassword: Story = {
  beforeEach({ msw }) {
    msw.use(
      inertiaRoute(
        "/link-account",
        LinkIdentityPage,
        () =>
          options(
            { proof: "password" },
            {
              errors: { currentPassword: "This is not your current password." },
            },
          ),
        "post",
      ),
    );
  },
  render: () => inertiaPage(LinkIdentityPage, options({ proof: "password" })),
  async play({ canvas, userEvent }) {
    await userEvent.type(canvas.getByLabelText("Password"), "a-guess");
    await userEvent.click(
      canvas.getByRole("button", { name: "Link and sign in" }),
    );
    await expect(
      await canvas.findByText("This is not your current password."),
    ).toBeVisible();
    await expect(canvas.getByLabelText("Password")).toHaveValue("");
  },
};

/** An account from an invitation, or one that only ever signed in with a provider. */
export const WithoutAPassword: Story = {
  beforeEach({ msw }) {
    msw.use(
      inertiaRoute(
        "/link-account/mail",
        LinkIdentityPage,
        () =>
          options(
            { proof: "mail" },
            {
              flash: {
                success:
                  "We sent the link. Open it in this browser within 30 minutes.",
              },
            },
          ),
        "post",
      ),
    );
  },
  render: () => inertiaPage(LinkIdentityPage, options({ proof: "mail" })),
  async play({ canvas, userEvent }) {
    await expect(canvas.queryByLabelText("Password")).toBeNull();
    await userEvent.click(
      canvas.getByRole("button", { name: "Send me the link" }),
    );
    await expect(await canvas.findByText(/We sent the link\./)).toBeVisible();
  },
};

/** The mailed link was opened here: one click left, so opening it by accident links nothing. */
export const MailConfirmed: Story = {
  render: () =>
    inertiaPage(
      LinkIdentityPage,
      options({ proof: "mail", mailConfirmed: true }),
    ),
};

/** The page asking for `proof`, sent and left without an answer. */
function withoutAnAnswer(
  proof: "password" | "mail",
  action: string,
  told: string,
): Story {
  const page = options({ proof });
  return {
    beforeEach: ({ msw }) =>
      answeredByHand(
        msw,
        "post",
        proof === "mail" ? "/link-account/mail" : "/link-account",
        LinkIdentityPage,
        () => page,
        {},
      ),
    render: () => inertiaPage(LinkIdentityPage, page),
    async play({ canvas, userEvent }) {
      if (proof === "password")
        await userEvent.type(canvas.getByLabelText("Password"), "a-guess");
      await userEvent.dblClick(canvas.getByRole("button", { name: action }));
      await waitFor(() => expect(sent).toHaveBeenCalledOnce());
      answer("no answer");
      await expect(await canvas.findByRole("alert")).toHaveTextContent(told);
      await aWhile();
      await expect(sent).toHaveBeenCalledOnce();
    },
  };
}

/** It may be linked, and the person already in: asking the provider again tells. */
export const LinkingWithoutAnAnswer: Story = withoutAnAnswer(
  "password",
  "Link and sign in",
  "Sign in with Google again to find out",
);

/** The mail may be on its way: another one is not needed to go on. */
export const SendingTheLinkWithoutAnAnswer: Story = withoutAnAnswer(
  "mail",
  "Send me the link",
  "Check your inbox before asking again",
);
