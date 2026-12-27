import { Link, router } from "@inertiajs/react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { ModalRoot } from "adonis-inertia-modal/react";
import { http, HttpResponse } from "msw";
import { useState } from "react";
import { expect, fn, screen, waitFor } from "storybook/test";

import { Checkbox } from "@workspace/ui/components/checkbox";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";

import { Form } from "@web/app/core/ui/components/form";
import { PageModal } from "@web/app/core/ui/components/page_modal";
import { SubmitButton } from "@web/app/core/ui/components/submit_button";

import { inertiaPage, inertiaRoute } from "../../src/inertia_page";
import { pressEscape } from "../../src/press_escape";

const reports = fn();
const saved = fn();

function Fields() {
  const [notifies, setNotifies] = useState(false);
  return (
    <>
      <Label htmlFor="name">Full name</Label>
      <Input id="name" name="fullName" defaultValue="Alan Turing" />
      <Label htmlFor="role">Role</Label>
      <Select name="role" defaultValue="user">
        <SelectTrigger id="role">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="user">User</SelectItem>
          <SelectItem value="manager">Manager</SelectItem>
        </SelectContent>
      </Select>
      <Label>
        <Checkbox
          name="notifies"
          onCheckedChange={(checked) => setNotifies(checked === true)}
        />
        Notify
      </Label>
      {notifies && (
        <Input name="channel" aria-label="Channel" defaultValue="mail" />
      )}
      <SubmitButton>Save</SubmitButton>
    </>
  );
}

function GuardedPage() {
  return (
    <main className="max-w-md space-y-4 p-6">
      <Link href="/reports">Reports</Link>
      <Form
        route="users.update"
        routeParams={{ id: 3 }}
        guard
        className="space-y-4"
      >
        <Fields />
      </Form>
      <ModalRoot />
    </main>
  );
}

function GuardedModal() {
  return (
    <PageModal title="Edit User" description="Change the account.">
      {() => (
        <Form route="users.update" routeParams={{ id: 3 }} guard>
          <Fields />
        </Form>
      )}
    </PageModal>
  );
}

const page = { component: "users/form", url: "/users/3", props: {} };

/** Draws no frame until the story calls it: what the person does comes before the first one. */
let drawFrames: () => void;

function holdFrames() {
  const { requestAnimationFrame, cancelAnimationFrame } = window;
  const held = new Map<number, FrameRequestCallback>();
  let last = 0;
  window.requestAnimationFrame = (callback) => {
    held.set(--last, callback);
    return last;
  };
  window.cancelAnimationFrame = (id) => {
    if (!held.delete(id)) cancelAnimationFrame(id);
  };
  drawFrames = () => {
    window.requestAnimationFrame = requestAnimationFrame;
    for (const [id, callback] of held) {
      held.delete(id);
      callback(performance.now());
    }
  };
  return () => {
    drawFrames();
    window.cancelAnimationFrame = cancelAnimationFrame;
  };
}

const meta = {
  title: "Forms/Guard",
  parameters: {
    layout: "fullscreen",
    docs: {
      description: {
        component:
          "`<Form guard>` asks before an exit throws away what was changed. The first change counts however early it comes: these stories hold the first frame until it is made.",
      },
    },
  },
  beforeEach({ msw }) {
    reports.mockClear();
    saved.mockClear();
    msw.use(
      http.get("/reports", () => {
        reports();
        return HttpResponse.error();
      }),
      inertiaRoute(
        "/users/3",
        GuardedPage,
        () => {
          saved();
          return page;
        },
        "put",
      ),
    );
    // Handled, or the test takes Inertia's rejection for an error of the page.
    const stop = router.on("networkError", () => false);
    const restore = holdFrames();
    return () => {
      restore();
      stop();
    };
  },
  render: () => inertiaPage(GuardedPage, page),
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const question = () =>
  screen.findByRole("alertdialog", { name: "Discard changes?" });
const link = () => screen.getByRole("link", { name: "Reports" });
const notify = () => screen.findByRole("checkbox", { name: "Notify" });

/** Leaves by the link, and nothing asks. */
async function leaves(userEvent: { click(element: Element): Promise<void> }) {
  await userEvent.click(link());
  await waitFor(() => expect(reports).toHaveBeenCalledOnce());
  await expect(screen.queryByRole("alertdialog")).toBeNull();
}

/** Types and goes on in one go, with no time for a render in between. */
function typeAnd(go: () => void) {
  const name = screen.getByLabelText<HTMLInputElement>("Full name");
  name.focus();
  document.execCommand("insertText", false, " II");
  go();
  return name;
}

/** Opened, with a role already chosen, and left at once. */
export const LeftAtOnce: Story = {
  async play({ userEvent }) {
    await notify();
    await leaves(userEvent);
  },
};

export const TypedBeforeTheFirstFrame: Story = {
  async play({ userEvent }) {
    await userEvent.type(await screen.findByLabelText("Full name"), " II");
    drawFrames();
    await userEvent.click(link());
    await question();
    await expect(reports).not.toHaveBeenCalled();
  },
};

/** A box ticked adds a field that was not there: it is a change, not a field that came late. */
export const TickedBeforeTheFirstFrame: Story = {
  async play({ userEvent }) {
    await userEvent.click(await notify());
    drawFrames();
    await userEvent.click(link());
    await question();
    await expect(reports).not.toHaveBeenCalled();
  },
};

/** The role had its value a few renders after the other fields: another one chosen is still a change. */
export const AnotherRoleBeforeTheFirstFrame: Story = {
  async play({ userEvent }) {
    await userEvent.click(await screen.findByRole("combobox"));
    await userEvent.click(
      await screen.findByRole("option", { name: "Manager" }),
    );
    drawFrames();
    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
    await userEvent.click(link());
    await question();
    await expect(reports).not.toHaveBeenCalled();
  },
};

/** Changed and put back, a field that another one shows included. */
export const RestoredBeforeTheFirstFrame: Story = {
  async play({ userEvent }) {
    const name = await screen.findByLabelText("Full name");
    await userEvent.type(name, "!{Backspace}");
    await userEvent.click(await notify());
    await screen.findByLabelText("Channel");
    await userEvent.click(await notify());
    drawFrames();
    await expect(name).toHaveValue("Alan Turing");
    await leaves(userEvent);
  },
};

export const TypedAndLeftAtOnce: Story = {
  async play() {
    await notify();
    const name = typeAnd(() => router.visit("/reports"));
    await question();
    await expect(reports).not.toHaveBeenCalled();
    await expect(name).toHaveValue("Alan Turing II");
  },
};

export const TypedAndEscAtOnce: Story = {
  render: () =>
    inertiaPage(GuardedPage, {
      ...page,
      modal: { component: "users/edit", Page: GuardedModal, props: {} },
    }),
  async play() {
    const dialog = await screen.findByRole("dialog", { name: "Edit User" });
    const name = dialog.querySelector<HTMLInputElement>("#name")!;
    name.focus();
    document.execCommand("insertText", false, " II");
    await pressEscape();
    await question();
    await expect(name).toHaveValue("Alan Turing II");
  },
};

/** Saved as it was, the form is still guarded: the next change asks. */
export const ChangedAfterSavingTheSame: Story = {
  async play({ userEvent }) {
    await notify();
    drawFrames();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(saved).toHaveBeenCalledOnce());
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Save" })).not.toHaveAttribute(
        "aria-disabled",
      ),
    );
    await userEvent.type(screen.getByLabelText("Full name"), " II");
    await userEvent.click(link());
    await question();
    await expect(reports).not.toHaveBeenCalled();
  },
};
