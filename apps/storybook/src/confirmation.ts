import { expect, screen, waitFor, within } from "storybook/test";

import { answer, aWhile, sent, toasted } from "./form_server";

type User = {
  type: (element: Element, text: string) => Promise<void>;
  keyboard: (text: string) => Promise<void>;
  dblClick: (element: Element) => Promise<void>;
};

/**
 * The open `ConfirmDialog` through every answer, over a form server that holds
 * the request: typed when asked to, sent once, told in place when there is no
 * answer, kept open by a refusal, closed at the end.
 */
export async function deletes(userEvent: User, action: string, typed?: string) {
  const dialog = within(await screen.findByRole("alertdialog"));
  const confirm = dialog.getByRole("button", { name: action });
  if (typed) {
    await expect(confirm).toBeDisabled();
    await userEvent.type(dialog.getByRole("textbox"), typed);
  }
  // In one go, before it renders again, and then as a person does.
  confirm.focus();
  confirm.click();
  confirm.click();
  await userEvent.keyboard("{Enter}");
  await userEvent.dblClick(confirm);
  await expect(await dialog.findByText("Sending…")).toBeInTheDocument();
  await expect(sent).toHaveBeenCalledOnce();
  await expect(confirm).toHaveFocus();
  await expect(dialog.getByRole("button", { name: "Close" })).toBeEnabled();

  answer("no answer");
  // The dialog may still be fading in.
  await waitFor(() =>
    expect(dialog.getByText("The server did not answer")).toBeVisible(),
  );
  await aWhile();
  await expect(toasted).not.toHaveBeenCalled();
  await expect(sent).toHaveBeenCalledOnce();

  await userEvent.keyboard("{Enter}");
  await waitFor(() => expect(sent).toHaveBeenCalledTimes(2));
  answer("refused");
  await waitFor(() =>
    expect(dialog.queryByText("The server did not answer")).toBeNull(),
  );
  await expect(confirm).toBeInTheDocument();

  await userEvent.keyboard("{Enter}");
  await waitFor(() => expect(sent).toHaveBeenCalledTimes(3));
  answer("accepted");
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
}
