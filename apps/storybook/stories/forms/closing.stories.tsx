import type { Meta, StoryObj } from "@storybook/react-vite";
import { createRef, useState } from "react";
import { flushSync } from "react-dom";
import { expect, fn, screen, waitFor } from "storybook/test";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@workspace/ui/components/alert-dialog";
import { Button } from "@workspace/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@workspace/ui/components/dialog";
import { Input } from "@workspace/ui/components/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@workspace/ui/components/sheet";

import { ConfirmDialog } from "@web/app/core/ui/components/confirm_dialog";
import { Form } from "@web/app/core/ui/components/form";
import { SubmitButton } from "@web/app/core/ui/components/submit_button";

import { clickAt, holdExit } from "../../src/closing";
import { answer, answeredByHand, sent } from "../../src/form_server";
import { inertiaPage } from "../../src/inertia_page";
import { reduceMotion } from "../../src/reduced_motion";

const confirmed = fn();
const pageClicked = fn();

/** The page behind, which is one button: a click that goes through reaches it. */
function Behind({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative h-dvh">
      <button
        type="button"
        aria-label="The page"
        className="absolute inset-0"
        onClick={() => pageClicked()}
      />
      <div className="relative w-fit p-6">{children}</div>
    </main>
  );
}

const meta = {
  title: "Forms/Closing",
  parameters: {
    layout: "fullscreen",
    docs: {
      description: {
        component:
          "A dialog, an alert dialog or a sheet that was closed takes no click and no key while it is still leaving the screen, and gives the keyboard back when it is gone. These stories stop the exit at its first frame to act on it.",
      },
    },
  },
  beforeEach() {
    confirmed.mockClear();
    pageClicked.mockClear();
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

function Approval({ stays = false }: { stays?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <Behind>
      <Button onClick={() => setOpen(true)}>Approve</Button>
      <ConfirmDialog
        open={open}
        onOpenChange={(next) => setOpen(stays || next)}
        title="Approve this request?"
        desc="The supplier is told at once."
        confirmText="Approve request"
        handleConfirm={() => {
          confirmed();
          setOpen(false);
        }}
      />
    </Behind>
  );
}

/** Cancelled, the button that confirms is still in view and no longer works. */
export const ConfirmingAfterCancelling: Story = {
  render: () => <Approval />,
  async play({ canvas, userEvent }) {
    const opener = canvas.getByRole("button", { name: "Approve" });
    await userEvent.click(opener);
    const confirm = await screen.findByRole("button", {
      name: "Approve request",
    });
    const box = confirm.getBoundingClientRect();
    const exit = holdExit();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await exit.held();
    await clickAt(userEvent, box);
    await userEvent.keyboard("{Enter}");
    await expect(confirmed).not.toHaveBeenCalled();
    await expect(pageClicked).not.toHaveBeenCalled();
    await exit.end();
    await waitFor(() => expect(opener).toHaveFocus());

    await userEvent.click(opener);
    await userEvent.click(
      await screen.findByRole("button", { name: "Approve request" }),
    );
    await expect(confirmed).toHaveBeenCalledOnce();
  },
};

/** Confirmed twice in a row, it is confirmed once. */
export const ConfirmingTwice: Story = {
  render: () => <Approval />,
  async play({ canvas, userEvent }) {
    await userEvent.click(canvas.getByRole("button", { name: "Approve" }));
    const confirm = await screen.findByRole("button", {
      name: "Approve request",
    });
    const box = confirm.getBoundingClientRect();
    const exit = holdExit();
    await userEvent.click(confirm);
    await exit.held();
    await clickAt(userEvent, box);
    await userEvent.keyboard("{Enter}");
    await expect(confirmed).toHaveBeenCalledOnce();
    await expect(pageClicked).not.toHaveBeenCalled();
    await exit.end();
  },
};

/** A close the owner refuses is no close: everything still works. */
export const ClosingRefused: Story = {
  render: () => <Approval stays />,
  async play({ canvas, userEvent }) {
    await userEvent.click(canvas.getByRole("button", { name: "Approve" }));
    const dialog = await screen.findByRole("alertdialog");
    await userEvent.keyboard("{Escape}");
    await expect(dialog).toHaveAttribute("data-state", "open");
    await expect(dialog).toContainElement(
      document.activeElement as HTMLElement,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Approve request" }),
    );
    await expect(confirmed).toHaveBeenCalledOnce();
  },
};

let setOpen: (open: boolean) => void;

function Search() {
  const [open, set] = useState(false);
  setOpen = set;
  return (
    <Dialog open={open} onOpenChange={set}>
      <DialogTrigger asChild>
        <Button>Search</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>Search</DialogTitle>
        <DialogDescription>What a shortcut opens and closes.</DialogDescription>
        <Input aria-label="Text" />
      </DialogContent>
    </Dialog>
  );
}

/** Opened again before it was gone (a shortcut pressed twice): it works, with the keyboard where it was. */
export const OpenedAgainWhileClosing: Story = {
  render: () => <Search />,
  async play({ canvas, userEvent }) {
    const opener = canvas.getByRole("button", { name: "Search" });
    await userEvent.click(opener);
    const text = await screen.findByRole("textbox");
    await waitFor(() => expect(text).toHaveFocus());
    const exit = holdExit();
    setOpen(false);
    await exit.held();
    setOpen(true);
    await waitFor(() => expect(text).toHaveFocus());
    await userEvent.keyboard("invoices");
    await expect(text).toHaveValue("invoices");

    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(opener).toHaveFocus());
  },
};

/**
 * The keyboard is out of it in the very task that closes it. `inert` alone takes
 * it out only at the next frame, and an Enter pressed before that still sends.
 */
export const KeyboardOutBeforeTheNextFrame: Story = {
  render: () => <Search />,
  async play({ canvas, userEvent }) {
    const opener = canvas.getByRole("button", { name: "Search" });
    await userEvent.click(opener);
    const text = await screen.findByRole("textbox");
    const dialog = screen.getByRole("dialog");
    await waitFor(() => expect(text).toHaveFocus());

    // Read with nothing awaited: a frame in between would hide it.
    flushSync(() => setOpen(false));
    const closed = {
      state: dialog.dataset.state,
      focusInside: dialog.contains(document.activeElement),
    };
    await expect(closed).toEqual({ state: "closed", focusInside: false });
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await waitFor(() => expect(opener).toHaveFocus());
  },
};

function OwnDialog() {
  return (
    <div inert>
      <dialog
        ref={(dialog) => {
          dialog?.showModal();
        }}
      >
        <input aria-label="Reason" autoFocus />
      </dialog>
    </div>
  );
}

/** Only the box that closes loses the keyboard: a dialog of the browser is in use even under something inert. */
export const TypingInAnotherDialogWhileClosing: Story = {
  render: function Render() {
    const [open, set] = useState(true);
    const [asked, setAsked] = useState(false);
    setOpen = set;
    return (
      <>
        <Sheet open={open} onOpenChange={set} modal={false}>
          <SheetContent onInteractOutside={(event) => event.preventDefault()}>
            <SheetTitle>Details</SheetTitle>
            <SheetDescription>Leaves the page in use.</SheetDescription>
            <Button onClick={() => setAsked(true)}>Ask</Button>
          </SheetContent>
        </Sheet>
        {asked && <OwnDialog />}
      </>
    );
  },
  async play({ userEvent }) {
    await userEvent.click(await screen.findByRole("button", { name: "Ask" }));
    const reason = await waitFor(() => {
      const found = document.querySelector("dialog input");
      expect(found).toHaveFocus();
      return found;
    });
    flushSync(() => setOpen(false));
    await expect(document.activeElement).toBe(reason);
  },
};

/** Closed along with the question inside it and opened again, the keyboard goes back to the dialog itself. */
export const OpenedAgainAfterItsConfirmation: Story = {
  render: function Render() {
    const [open, set] = useState(true);
    setOpen = set;
    return (
      <Dialog open={open} onOpenChange={set}>
        <DialogContent>
          <DialogTitle>Request</DialogTitle>
          <DialogDescription>Asks before it approves.</DialogDescription>
          <Approval />
        </DialogContent>
      </Dialog>
    );
  },
  async play({ userEvent }) {
    const request = await screen.findByRole("dialog");
    await userEvent.click(screen.getByRole("button", { name: "Approve" }));
    const question = await screen.findByRole("alertdialog");
    const exit = holdExit(request);
    setOpen(false);
    await userEvent.click(
      screen.getByRole("button", { name: "Approve request" }),
    );
    await exit.held();
    await waitFor(() => expect(question).not.toBeInTheDocument());
    setOpen(true);
    await waitFor(() =>
      expect(request).toContainElement(document.activeElement as HTMLElement),
    );
  },
};

/** Turned on or off while a layer leaves, the setting does not keep it over the page. */
export const AskingForLessMotionWhileClosing: Story = {
  render: () => (
    <Behind>
      <div className="flex gap-3">
        <Search />
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button>Approve</Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogTitle>Approve this request?</AlertDialogTitle>
            <AlertDialogDescription>
              The supplier is told at once.
            </AlertDialogDescription>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
          </AlertDialogContent>
        </AlertDialog>
        <Sheet>
          <SheetTrigger asChild>
            <Button>Details</Button>
          </SheetTrigger>
          <SheetContent>
            <SheetTitle>Details</SheetTitle>
            <SheetDescription>Read beside the page.</SheetDescription>
          </SheetContent>
        </Sheet>
      </div>
    </Behind>
  ),
  async play({ canvas, userEvent }) {
    for (const name of ["Search", "Approve", "Details"]) {
      for (const from of ["normal", "reduced"]) {
        const opener = canvas.getByRole("button", { name });
        let restore = from === "reduced" ? reduceMotion() : () => {};
        await userEvent.click(opener);
        await waitFor(() =>
          expect(
            document.querySelector('[data-state="open"][role]'),
          ).toBeTruthy(),
        );
        const exit = holdExit();
        await userEvent.keyboard("{Escape}");
        await exit.held();
        restore();
        restore = from === "normal" ? reduceMotion() : () => {};
        // It only fades, and still ends by itself.
        const [leaving] = exit.layer.getAnimations();
        await expect(leaving).toBeDefined();
        leaving.play();
        await waitFor(() => expect(exit.layer).not.toBeInTheDocument());
        await waitFor(() => expect(opener).toHaveFocus());
        restore();
      }
    }
    await userEvent.click(canvas.getByRole("button", { name: "The page" }));
    await expect(pageClicked).toHaveBeenCalledOnce();
  },
};

/** A click on a sheet that is leaving does not reach the page behind. */
export const ClickingASheetThatIsLeaving: Story = {
  render: () => (
    <Behind>
      <Sheet>
        <SheetTrigger asChild>
          <Button>Details</Button>
        </SheetTrigger>
        <SheetContent>
          <SheetTitle>Details</SheetTitle>
          <SheetDescription>Read beside the page.</SheetDescription>
          <Button onClick={() => confirmed()}>Approve request</Button>
        </SheetContent>
      </Sheet>
    </Behind>
  ),
  async play({ canvas, userEvent }) {
    const opener = canvas.getByRole("button", { name: "Details" });
    await userEvent.click(opener);
    const inside = await screen.findByRole("button", {
      name: "Approve request",
    });
    const exit = holdExit();
    await Promise.all(exit.layer.getAnimations().map((each) => each.finished));
    const box = inside.getBoundingClientRect();
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    await exit.held();
    await clickAt(userEvent, box);
    await userEvent.keyboard("{Enter}");
    await expect(confirmed).not.toHaveBeenCalled();
    await expect(pageClicked).not.toHaveBeenCalled();
    await exit.end();
    await waitFor(() => expect(opener).toHaveFocus());

    await userEvent.click(canvas.getByRole("button", { name: "The page" }));
    await expect(pageClicked).toHaveBeenCalledOnce();
  },
};

/** A confirmation inside a dialog, itself with a button under it. */
export const ClickingAConfirmationThatIsLeaving: Story = {
  render: () => (
    <Dialog defaultOpen>
      <DialogContent>
        <DialogTitle>Request</DialogTitle>
        <DialogDescription>Still open under the question.</DialogDescription>
        <Button className="h-40" onClick={() => pageClicked()}>
          Save
        </Button>
        <Approval />
      </DialogContent>
    </Dialog>
  ),
  async play({ userEvent }) {
    const save = await screen.findByRole("button", { name: "Save" });
    await userEvent.click(screen.getByRole("button", { name: "Approve" }));
    const question = await screen.findByRole("alertdialog");
    const exit = holdExit(question);
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await exit.held();
    await clickAt(userEvent, save.getBoundingClientRect());
    await expect(pageClicked).not.toHaveBeenCalled();
    await exit.end();

    await clickAt(userEvent, save.getBoundingClientRect());
    await expect(pageClicked).toHaveBeenCalledOnce();
  },
};

/** What is opened over a sheet works while the sheet leaves from under it. */
export const UsingWhatIsOverASheetThatIsLeaving: Story = {
  render: function Render() {
    const [open, set] = useState(true);
    const [noted, setNoted] = useState(false);
    setOpen = set;
    return (
      <>
        <Sheet open={open} onOpenChange={set}>
          <SheetContent>
            <SheetTitle>Details</SheetTitle>
            <SheetDescription>Leaves first.</SheetDescription>
            <Button onClick={() => setNoted(true)}>Add note</Button>
          </SheetContent>
        </Sheet>
        <Dialog open={noted} onOpenChange={setNoted} modal={false}>
          <DialogContent>
            <DialogTitle>Note</DialogTitle>
            <DialogDescription>Leaves the page in use.</DialogDescription>
            <Button onClick={() => confirmed()}>Keep note</Button>
          </DialogContent>
        </Dialog>
      </>
    );
  },
  async play({ userEvent }) {
    await userEvent.click(
      await screen.findByRole("button", { name: "Add note" }),
    );
    const keep = await screen.findByRole("button", { name: "Keep note" });
    const exit = holdExit(
      document.querySelector<HTMLElement>('[data-slot="sheet-content"]')!,
    );
    setOpen(false);
    await exit.held();
    await clickAt(userEvent, keep.getBoundingClientRect());
    await expect(confirmed).toHaveBeenCalledOnce();
    await exit.end();
  },
};

const ownBox = createRef<HTMLDivElement>();

/** What the owner gives the box stays: its own element, its ref, and `inert` while it is open. */
export const ABoxOfItsOwn: Story = {
  render: () => (
    <AlertDialog defaultOpen>
      <AlertDialogContent asChild inert ref={ownBox}>
        <form aria-label="Own form">
          <AlertDialogTitle>Own form</AlertDialogTitle>
          <AlertDialogDescription>Is the box itself.</AlertDialogDescription>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  ),
  async play() {
    const box = await waitFor(() => {
      const found = document.querySelector(
        '[data-slot="alert-dialog-content"]',
      );
      expect(found).not.toBeNull();
      return found!;
    });
    await expect(box.tagName).toBe("FORM");
    await expect(ownBox.current).toBe(box);
    await expect(box).toHaveAttribute("inert");
  },
};

/** One name after another: accepted, this form stays. */
function AddingSeveral() {
  return (
    <Dialog defaultOpen>
      <DialogContent>
        <DialogTitle>Add tokens</DialogTitle>
        <DialogDescription>Each one is saved as it is added.</DialogDescription>
        <Form route="tokens.store" resetOnSuccess className="space-y-4">
          <Input name="name" aria-label="Name" />
          <SubmitButton>Add</SubmitButton>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

const several = { component: "tokens/several", url: "/tokens", props: {} };

/** A form that stays open sends as many times as it is asked to. */
export const SendingAgainFromAnOpenForm: Story = {
  beforeEach: ({ msw }) =>
    answeredByHand(
      msw,
      "post",
      "/settings/tokens",
      AddingSeveral,
      () => several,
      { name: "Taken" },
    ),
  render: () => inertiaPage(AddingSeveral, several),
  async play({ userEvent }) {
    const name = await screen.findByRole("textbox");
    for (const [index, given] of [
      "accepted" as const,
      "refused" as const,
      "accepted" as const,
    ].entries()) {
      await userEvent.clear(name);
      await userEvent.type(name, `CI ${index}{Enter}`);
      await waitFor(() => expect(sent).toHaveBeenCalledTimes(index + 1));
      await expect(sent.mock.lastCall![0]).toContain(`CI ${index}`);
      answer(given);
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Add" })).not.toHaveAttribute(
          "aria-disabled",
        ),
      );
    }
  },
};
