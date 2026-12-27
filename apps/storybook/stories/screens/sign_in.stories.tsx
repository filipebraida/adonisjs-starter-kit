import type { ComponentType } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, waitFor } from "storybook/test";

import ForgotPasswordPage from "@web/app/auth/ui/pages/forgot_password";
import SignInPage from "@web/app/auth/ui/pages/sign_in";
import SignUpPage from "@web/app/auth/ui/pages/sign_up";

import {
  answer,
  answeredByHand,
  aWhile,
  sent,
  toasted,
} from "../../src/form_server";
import { inertiaPage } from "../../src/inertia_page";

const meta = {
  title: "Screens/Sign in",
  parameters: {
    docs: {
      description: {
        component:
          "The pages before sign-in. None of them says whether an account exists, except sign-up, whose e-mail must be free. Without an answer each one tells what sending again would do.",
      },
    },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

/** One of the pages, its form answered by the story; every page the server sends back carries `flash`. */
function byHand<P>(
  Page: ComponentType<P>,
  component: string,
  url: string,
  flash: { error?: string; success?: string },
  refusal: Record<string, string>,
) {
  const page = { component, url, props: {} } as Parameters<
    typeof inertiaPage<P>
  >[1];
  return {
    beforeEach: ({
      msw,
    }: Pick<Parameters<NonNullable<Story["play"]>>[0], "msw">) =>
      answeredByHand(
        msw,
        "post",
        url,
        Page,
        () => ({ ...page, flash }),
        refusal,
      ),
    render: () => inertiaPage(Page, page),
  } satisfies Story;
}

const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const button = (name: string) => screen.getByRole("button", { name });
const WRONG = "Invalid credentials";

const signIn = byHand(
  SignInPage,
  "auth/sign_in",
  "/login",
  { error: WRONG },
  { E_INVALID_CREDENTIALS: "E_INVALID_CREDENTIALS" },
);

/** Sent once. Wrong, only the password is cleared. Tried again without an answer, the first error is gone and nothing is sent by itself. */
export const SigningIn: Story = {
  ...signIn,
  async play({ userEvent }) {
    await userEvent.type(field("Email"), "ada@example.com");
    await userEvent.type(field("Password"), "a-guess");
    await userEvent.dblClick(button("Sign In"));
    await expect(await screen.findByText("Sending…")).toBeInTheDocument();
    await expect(button("Sign In")).toHaveFocus();
    await expect(sent).toHaveBeenCalledOnce();
    answer("refused");
    await expect(await screen.findByText(WRONG)).toBeVisible();
    await expect(field("Email")).toHaveValue("ada@example.com");
    await expect(field("Password")).toHaveValue("");

    await userEvent.type(field("Password"), "another-guess{Enter}");
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(2));
    answer("no answer");
    await expect(
      await screen.findByText(/you may already be signed in/),
    ).toBeVisible();
    await expect(screen.queryByText(WRONG)).toBeNull();
    await expect(field("Password")).toHaveValue("another-guess");
    await aWhile();
    await expect(toasted).not.toHaveBeenCalled();
    await expect(sent).toHaveBeenCalledTimes(2);
  },
};

/** The page expired before it was sent: what was typed stays, and the error of the try before does not. */
export const SigningInOnAnExpiredPage: Story = {
  ...signIn,
  async play({ userEvent }) {
    await userEvent.type(field("Email"), "ada@example.com");
    await userEvent.type(field("Password"), "a-guess{Enter}");
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    answer("refused");
    await screen.findByText(WRONG);
    await userEvent.type(field("Password"), "another-guess{Enter}");
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(2));
    answer(419);
    await waitFor(() => expect(screen.queryByText(WRONG)).toBeNull());
    await expect(field("Password")).toHaveValue("another-guess");
  },
};

const TAKEN = "The email has already been taken";

/** Refused, the passwords are cleared and the rest stays. Without an answer the account may exist, and be open. */
export const SigningUp: Story = {
  ...byHand(SignUpPage, "auth/sign_up", "/sign-up", {}, { email: TAKEN }),
  async play({ userEvent }) {
    const passwords = () => [field("Password"), field("Confirm your password")];
    const typePasswords = async () => {
      for (const input of passwords())
        await userEvent.type(input, "a-password");
    };
    await userEvent.type(field("Full Name"), "Ada Lovelace");
    await userEvent.type(field("Email"), "ada@example.com");
    await typePasswords();
    await userEvent.dblClick(button("Create Account"));
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    answer("refused");
    await expect(await screen.findByText(TAKEN)).toBeVisible();
    await expect(field("Full Name")).toHaveValue("Ada Lovelace");
    for (const input of passwords()) await expect(input).toHaveValue("");

    await typePasswords();
    await userEvent.click(button("Create Account"));
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(2));
    answer("no answer");
    await expect(
      await screen.findByText(/the account may have been created/),
    ).toBeVisible();
    await expect(screen.queryByText(TAKEN)).toBeNull();
    await aWhile();
    await expect(sent).toHaveBeenCalledTimes(2);
  },
};

const SENT = "If the e-mail belongs to an account, a link is on its way.";

/** The answer is the same with or without an account. Asked again without an answer, "on its way" is not said of the second try. */
export const AskingForAResetLink: Story = {
  ...byHand(
    ForgotPasswordPage,
    "auth/forgot_password",
    "/forgot-password",
    { success: SENT },
    {},
  ),
  async play({ userEvent }) {
    await userEvent.type(field("Email"), "ada@example.com");
    await userEvent.dblClick(button("Send"));
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    answer("accepted");
    await expect(await screen.findByText(SENT)).toBeVisible();
    await expect(field("Email")).toHaveValue("");

    await userEvent.type(field("Email"), "grace@example.com{Enter}");
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(2));
    answer("no answer");
    await expect(
      await screen.findByText(/asking again only sends the same link/),
    ).toBeVisible();
    await expect(screen.queryByText(SENT)).toBeNull();
    await expect(field("Email")).toHaveValue("grace@example.com");
    await aWhile();
    await expect(sent).toHaveBeenCalledTimes(2);
  },
};
