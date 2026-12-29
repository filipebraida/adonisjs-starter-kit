import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, waitFor, within } from "storybook/test";

import { Button } from "@workspace/ui/components/button";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@workspace/ui/components/sheet";

import {
  ON_A_PHONE,
  pictureOf,
  pressKey,
  strongChange,
} from "../../src/keyboard_focus";

const meta = {
  title: "Content/Side panel",
  parameters: {
    docs: {
      description: {
        component:
          "Something to read beside the screen. `SheetBody` is what scrolls between the header and the footer: it takes the focus, so the keyboard scrolls it too, and has a name of its own. A form does not need it: its fields take the focus.",
      },
    },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

/** Longer than the panel: the keyboard starts on the text, reads it to the end and goes on to what is in it and below. */
export const Reading: Story = {
  ...ON_A_PHONE,
  render: () => (
    <Sheet>
      <SheetTrigger asChild>
        <Button className="m-4">Delivery terms</Button>
      </SheetTrigger>
      <SheetContent size="wide">
        <SheetHeader>
          <SheetTitle>Delivery terms</SheetTitle>
          <SheetDescription>What the supplier agreed to.</SheetDescription>
        </SheetHeader>
        <SheetBody aria-label="Delivery terms">
          <div className="space-y-4">
            {Array.from({ length: 12 }, (_, index) => (
              <p key={index}>
                {index + 1}. The supplier delivers on a working day, tells the
                buyer the day before and waits while the boxes are counted.
              </p>
            ))}
            <a href="#contract" className="text-primary underline">
              The whole contract
            </a>
          </div>
        </SheetBody>
        <SheetFooter>
          <Button variant="outline">Print</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  ),
  async play({ canvas }) {
    // Only the tests can press the browser's keys.
    if (import.meta.env.MODE !== "test") return;
    const opener = canvas.getByRole("button", { name: "Delivery terms" });
    opener.focus();
    await pressKey("{Enter}");
    const panel = await screen.findByRole("dialog");
    await Promise.all(panel.getAnimations().map(({ finished }) => finished));
    const body = within(panel).getByRole("region", { name: "Delivery terms" });
    await expect(body).toHaveFocus();

    await pressKey("{End}");
    const end = body.scrollHeight - body.clientHeight;
    await expect(end).toBeGreaterThan(0);
    await waitFor(() => expect(Math.abs(body.scrollTop - end)).toBeLessThan(1));
    const focused = await pictureOf(body);

    await pressKey("{Tab}");
    await expect(within(body).getByRole("link")).toHaveFocus();
    await pressKey("{Tab}");
    await expect(
      within(panel).getByRole("button", { name: "Print" }),
    ).toHaveFocus();
    // A line of one pixel around it, at 3:1 over what is there without the focus.
    await expect(strongChange(await pictureOf(body), focused)).toBeGreaterThan(
      2 * (body.offsetWidth + body.offsetHeight),
    );
    await pressKey("{Tab}");
    await expect(
      within(panel).getByRole("button", { name: "Close" }),
    ).toHaveFocus();
    await pressKey("{Tab}");
    await expect(body).toHaveFocus();

    await pressKey("{Escape}");
    await waitFor(() => expect(panel).not.toBeInTheDocument());
    await waitFor(() => expect(opener).toHaveFocus());
  },
};

export const ReadingDark: Story = {
  ...Reading,
  globals: { ...Reading.globals, theme: "dark" },
};
