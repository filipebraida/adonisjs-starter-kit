/**
 * Presses Esc. In the tests the key is the browser's own, the only one a native
 * `<dialog>` closes on. On the board no script can press it, so this does what the
 * browser does: the key first and, when nothing open took it, `cancel` on the dialog.
 */
export async function pressEscape() {
  if (import.meta.env.MODE === "test") {
    const { userEvent } = await import("vitest/browser");
    return userEvent.keyboard("{Escape}");
  }
  const key = { key: "Escape", bubbles: true, cancelable: true };
  const target = document.activeElement ?? document.body;
  if (target.dispatchEvent(new KeyboardEvent("keydown", key))) {
    document
      .querySelector("dialog[open]")
      ?.dispatchEvent(new Event("cancel", { cancelable: true }));
  }
}
