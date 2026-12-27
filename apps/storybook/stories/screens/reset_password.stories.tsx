import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, waitFor } from "storybook/test";

import ResetPasswordPage from "@web/app/auth/ui/pages/reset_password";

import {
  answer,
  answeredByHand,
  aWhile,
  sent as sentByHand,
} from "../../src/form_server";
import { inertiaPage, inertiaRoute } from "../../src/inertia_page";

const URL = "/reset-password/example";

const options = (hasLinkedAccounts: boolean, extra = {}) => ({
  component: "auth/reset_password",
  url: URL,
  props: { token: "example", hasLinkedAccounts },
  ...extra,
});

const meta = {
  title: "Screens/Reset password",
  parameters: {
    docs: {
      description: {
        component:
          "The page of a mailed link: a forgotten password, or the first one of an invitation. An account some provider opens is also asked whether to disconnect it, for whoever suspects someone else got in.",
      },
    },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

/** An invitation, or an account no provider opens: only the password is asked. */
export const NothingLinked: Story = {
  render: () => inertiaPage(ResetPasswordPage, options(false)),
  async play({ canvas }) {
    await expect(await canvas.findByLabelText("New password")).toBeVisible();
    await expect(canvas.queryByRole("checkbox")).toBeNull();
  },
};

const sent = fn();

/** Unticked at first; a refused password does not lose the choice, and it goes with the form. */
export const WithLinkedAccounts: Story = {
  beforeEach({ msw }) {
    sent.mockClear();
    msw.use(
      inertiaRoute(
        URL,
        ResetPasswordPage,
        (_query, _url, request) => {
          void request.json().then(sent);
          return options(true, {
            errors: {
              password: "The password field must have at least 8 characters",
            },
          });
        },
        "post",
      ),
    );
  },
  render: () => inertiaPage(ResetPasswordPage, options(true)),
  async play({ canvas, userEvent }) {
    const choice = await canvas.findByRole("checkbox", {
      name: "Also disconnect the linked accounts",
    });
    const send = async () => {
      await userEvent.type(canvas.getByLabelText("New password"), "short");
      await userEvent.type(canvas.getByLabelText("Confirm password"), "short");
      await userEvent.click(
        canvas.getByRole("button", { name: "Reset password" }),
      );
    };

    await expect(choice).not.toBeChecked();
    await send();
    await canvas.findByText(/at least 8 characters/);
    await expect(sent.mock.lastCall![0]).not.toHaveProperty("unlinkIdentities");

    await userEvent.click(choice);
    await send();
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(2));
    await expect(sent.mock.lastCall![0]).toHaveProperty(
      "unlinkIdentities",
      "on",
    );
    await expect(choice).toBeChecked();
  },
};

/** No answer: the link works once, so the way to know is to sign in. The passwords stay in their fields, the choice too. */
export const WithoutAnAnswer: Story = {
  beforeEach: ({ msw }) =>
    answeredByHand(
      msw,
      "post",
      URL,
      ResetPasswordPage,
      () => options(true),
      {},
    ),
  render: () => inertiaPage(ResetPasswordPage, options(true)),
  async play({ canvas, userEvent }) {
    const password = await canvas.findByLabelText("New password");
    await userEvent.type(password, "a-password");
    await userEvent.type(
      canvas.getByLabelText("Confirm password"),
      "a-password",
    );
    await userEvent.click(canvas.getByRole("checkbox"));
    await userEvent.dblClick(
      canvas.getByRole("button", { name: "Reset password" }),
    );
    await waitFor(() => expect(sentByHand).toHaveBeenCalledOnce());
    answer("no answer");
    const alert = await canvas.findByRole("alert");
    await expect(alert).toHaveTextContent("this link works only once");
    await expect(canvas.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/login",
    );
    await aWhile();
    await expect(sentByHand).toHaveBeenCalledOnce();
    await expect(password).toHaveValue("a-password");
    await expect(canvas.getByRole("checkbox")).toBeChecked();
  },
};
