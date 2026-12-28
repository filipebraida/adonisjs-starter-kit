import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn, screen, waitFor } from "storybook/test";

import { Button } from "@workspace/ui/components/button";
import { CopyButton } from "@workspace/ui/components/copy-button";
import { Input } from "@workspace/ui/components/input";

const write = fn();
const copied = fn();
const changed = fn();

function Token({ delay }: { delay?: number }) {
  return (
    <div className="flex w-96 max-w-full gap-2 p-8">
      <Input aria-label="Token" value="oat_MS4xYzJmM2E0" readOnly />
      <CopyButton
        content="oat_MS4xYzJmM2E0"
        delay={delay}
        onCopy={copied}
        onCopyChange={changed}
        label="Copy token"
        copiedLabel="Token copied"
        failedLabel="Could not copy. Select the token and copy it by hand."
      />
    </div>
  );
}

const meta = {
  title: "Forms/Copy button",
  parameters: {
    docs: {
      description: {
        component:
          "It says how it went on itself. A failure is also written beside it, with what to do instead, and stays until it is tried again, left or dismissed with Esc.",
      },
    },
  },
  beforeEach() {
    for (const mock of [write, copied, changed]) mock.mockReset();
    const { clipboard } = navigator;
    const use = (value: unknown) =>
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value,
      });
    use({ writeText: write });
    return () => use(clipboard);
  },
  render: () => <Token />,
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const Ready: Story = {};

/** Kept for a minute here, to be looked at: in the app it goes back after three seconds. */
export const Copied: Story = {
  render: () => <Token delay={60_000} />,
  async play({ canvas, userEvent }) {
    const copy = canvas.getByRole("button", { name: "Copy token" });
    const { width, height } = copy.getBoundingClientRect();
    await userEvent.click(copy);
    await waitFor(() => expect(copy).toHaveAccessibleName("Token copied"));
    await expect(canvas.getByRole("status")).toHaveTextContent("Token copied");
    await expect(copy).toHaveFocus();
    const box = copy.getBoundingClientRect();
    await expect([box.width, box.height]).toEqual([width, height]);
  },
};

export const Failed: Story = {
  async play({ canvas, userEvent }) {
    write.mockRejectedValue(new Error("Denied"));
    const copy = canvas.getByRole("button", { name: "Copy token" });
    await userEvent.click(copy);
    await waitFor(() =>
      expect(
        document.querySelector('[data-slot="tooltip-content"]'),
      ).toBeVisible(),
    );
    await expect(canvas.getByRole("status")).toHaveTextContent(
      "Could not copy. Select the token and copy it by hand.",
    );
    // Still what it does: it can be tried again.
    await expect(copy).toHaveAccessibleName("Copy token");
    await expect(copy).toHaveFocus();
    await expect(copied).not.toHaveBeenCalled();
  },
};

export const TriedAgainAfterFailing: Story = {
  async play({ canvas, userEvent }) {
    write.mockRejectedValueOnce(new Error("Denied"));
    const copy = canvas.getByRole("button", { name: "Copy token" });
    await userEvent.click(copy);
    await screen.findByRole("tooltip");

    await userEvent.click(copy);
    await waitFor(() => expect(copy).toHaveAccessibleName("Token copied"));
    await waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());
    await expect(copied).toHaveBeenCalledOnce();
    await expect(copy).toHaveFocus();

    write.mockRejectedValueOnce(new Error("Denied"));
    await userEvent.click(copy);
    await screen.findByRole("tooltip");
    await expect(copy).toHaveAccessibleName("Copy token");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());
    await expect(copy).toHaveFocus();
  },
};

/** What the consumer does with the copy fails: it was copied all the same, and the error is still reported. */
export const CopiedForSomeoneWhoThrows: Story = {
  async play({ canvas, userEvent }) {
    const reported = fn();
    const report = (event: PromiseRejectionEvent) => {
      event.stopImmediatePropagation();
      event.preventDefault();
      reported(event.reason.message);
    };
    window.addEventListener("unhandledrejection", report, true);
    try {
      const copy = canvas.getByRole("button", { name: "Copy token" });
      for (const callback of [copied, changed]) {
        callback.mockImplementationOnce(() => {
          throw new Error("From the consumer");
        });
        await userEvent.click(copy);
        await waitFor(() => expect(reported).toHaveBeenCalledOnce());
        await expect(reported).toHaveBeenCalledWith("From the consumer");
        await expect(copy).toHaveAccessibleName("Token copied");
        await expect(screen.queryByRole("tooltip")).toBeNull();
        await expect(changed).not.toHaveBeenCalledWith(false);
        reported.mockClear();
      }
    } finally {
      window.removeEventListener("unhandledrejection", report, true);
    }
  },
};

/** Without the clipboard of a secure page: the failure is left by going to the token, to copy it by hand. */
export const CopiedByHand: Story = {
  beforeEach() {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: undefined,
    });
    const { execCommand } = document;
    document.execCommand = () => false;
    return () => {
      document.execCommand = execCommand;
    };
  },
  async play({ canvas, userEvent }) {
    const copy = canvas.getByRole("button", { name: "Copy token" });
    const token = canvas.getByRole<HTMLInputElement>("textbox");
    await userEvent.click(copy);
    await screen.findByRole("tooltip");
    await expect(copy).toHaveFocus();

    await userEvent.tripleClick(token);
    await expect(
      token.value.slice(token.selectionStart!, token.selectionEnd!),
    ).toBe(token.value);
    await waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());

    document.execCommand = () => true;
    await userEvent.click(copy);
    await waitFor(() => expect(copy).toHaveAccessibleName("Token copied"));
    await expect(copy).toHaveFocus();
  },
};

/** The first answer comes last: it is about a click that no longer counts. */
export const ClickedTwice: Story = {
  async play({ canvas, userEvent }) {
    const first = Promise.withResolvers<void>();
    write.mockReturnValueOnce(first.promise);
    const copy = canvas.getByRole("button", { name: "Copy token" });
    await userEvent.dblClick(copy);
    await waitFor(() => expect(copy).toHaveAccessibleName("Token copied"));
    first.reject(new Error("Denied"));
    await first.promise.catch(() => {});
    await expect(copy).toHaveAccessibleName("Token copied");
    await expect(screen.queryByRole("tooltip")).toBeNull();
    await expect(copied).toHaveBeenCalledOnce();
  },
};

/** Gone while it waited, or before it went back: it calls no one. */
export const GoneBeforeItAnswers: Story = {
  render: function Render() {
    const [shown, setShown] = useState(true);
    return (
      <div className="p-8">
        <Button variant="outline" onClick={() => setShown(!shown)}>
          Toggle
        </Button>
        {shown && <Token delay={0} />}
      </div>
    );
  },
  async play({ canvas, userEvent }) {
    const answer = Promise.withResolvers<void>();
    write.mockReturnValueOnce(answer.promise);
    await userEvent.click(canvas.getByRole("button", { name: "Copy token" }));
    await userEvent.click(canvas.getByRole("button", { name: "Toggle" }));
    answer.resolve();
    await answer.promise;
    await expect(copied).not.toHaveBeenCalled();
    await expect(changed).not.toHaveBeenCalled();
  },
};
