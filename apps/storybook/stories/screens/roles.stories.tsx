import { router } from "@inertiajs/react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, waitFor, within } from "storybook/test";

import CreateRolePage from "@web/app/auth/ui/pages/roles/create";
import RolesPage from "@web/app/auth/ui/pages/roles/index";

import {
  answer,
  answeredByHand,
  aWhile,
  sent,
  toasted,
} from "../../src/form_server";
import { inertiaPage, inertiaRoute } from "../../src/inertia_page";
import { actOnExit } from "../../src/closing";
import { pressEscape } from "../../src/press_escape";
import { deletes } from "../../src/confirmation";

const VOCABULARY = [
  "tokens.create",
  "tokens.delete",
  "tokens.view_list",
  "users.audit",
  "users.create",
  "users.delete",
  "users.impersonate",
  "users.invite",
  "users.manage_roles",
  "users.update",
  "users.view_list",
  "workflows.view",
];

const meta = {
  title: "Screens/Roles",
  parameters: {
    docs: {
      description: {
        component:
          "What each role grants, in words: the roles in code by their name and purpose, every capability as a sentence grouped by its domain. The slug stays in the tooltip.",
      },
    },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const page = {
  component: "auth/roles/index",
  url: "/roles",
  props: {
    vocabulary: VOCABULARY,
    canManage: true,
    roles: [
      {
        name: "admin",
        structural: true,
        capabilities: ["tokens.*", "users.*", "workflows.*"],
        members: 2,
      },
      {
        name: "manager",
        structural: true,
        capabilities: ["users.view_list", "users.create", "users.invite"],
        members: 5,
      },
      { name: "user", structural: true, capabilities: [], members: 120 },
      {
        name: "ethics_committee",
        structural: false,
        capabilities: ["users.audit"],
        members: 0,
      },
    ],
  },
};

export const Default: Story = {
  render: () => inertiaPage(RolesPage, page),
  async play({ canvas }) {
    await expect(canvas.getByText("Administrator")).toBeVisible();
    await expect(canvas.getByText("Invite users")).toBeVisible();
    // A wildcard grant reads as the whole area, never as `users.*`.
    await expect(canvas.queryByText("users.*")).toBeNull();
    await expect(canvas.getAllByText("Everything in this area")).toHaveLength(
      3,
    );
    await expect(canvas.getByText("ethics_committee")).toBeVisible();
  },
};

const REFUSED = "The name field format is invalid";

const NEW_ROLE = {
  component: "auth/roles/create",
  Page: CreateRolePage,
  props: {},
};

/** "New role" over the page, its form answered by the story, when it says so. */
const createdByHand = {
  beforeEach({ msw }: Pick<Parameters<NonNullable<Story["play"]>>[0], "msw">) {
    // The page-modal closes when the page under it arrives.
    msw.use(inertiaRoute("/roles", RolesPage, () => page));
    return answeredByHand(msw, "post", "/roles", RolesPage, () => page, {
      name: REFUSED,
    });
  },
  render: () =>
    inertiaPage(RolesPage, {
      ...page,
      modal: NEW_ROLE,
    }),
} satisfies Story;

/** One field: sent once, refused under it, and closed when it is accepted. */
export const CreatingARole: Story = {
  ...createdByHand,
  async play({ userEvent }) {
    const name = await screen.findByLabelText("Role name");
    await waitFor(() => expect(name).toHaveFocus());
    await userEvent.keyboard("Ethics!{Enter}{Enter}");
    await expect(await screen.findByText("Sending…")).toBeInTheDocument();
    await expect(sent).toHaveBeenCalledOnce();
    answer("refused");
    // The modal may still be fading in.
    await waitFor(() => expect(screen.getByText(REFUSED)).toBeVisible());
    await expect(name).toHaveValue("Ethics!");
    await expect(name).toHaveFocus();

    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(2));
    answer("accepted");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  },
};

/** No answer: told once, in the form. One word is not worth a question: leaving closes at once. */
export const CreatingARoleWithoutAnAnswer: Story = {
  ...createdByHand,
  async play({ userEvent }) {
    const name = await screen.findByLabelText("Role name");
    await waitFor(() => expect(name).toHaveFocus());
    await userEvent.keyboard("ethics{Enter}");
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    answer("no answer");
    await expect(await screen.findByRole("alert")).toHaveTextContent(
      "a role is never created twice",
    );
    await aWhile();
    await expect(toasted).not.toHaveBeenCalled();
    await expect(sent).toHaveBeenCalledOnce();
    await expect(name).toHaveValue("ethics");

    await pressEscape();
    await expect(screen.queryByRole("alertdialog")).toBeNull();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  },
};

/** The same modal, opened by its link: only this way it has a way out to be seen. */
const openedByItsLink = {
  beforeEach(context: Parameters<typeof createdByHand.beforeEach>[0]) {
    context.msw.use(
      inertiaRoute("/roles/create", RolesPage, () => ({
        ...page,
        modal: NEW_ROLE,
      })),
    );
    return createdByHand.beforeEach(context);
  },
  render: () =>
    inertiaPage(RolesPage, {
      ...page,
      pages: { [NEW_ROLE.component]: NEW_ROLE.Page },
    }),
} satisfies Story;

/** Typed and left, with no question to ask, then accepted: acting on it while it leaves sends nothing more. */
export const ActingOnARoleThatLeaves: Story = {
  ...openedByItsLink,
  async play({ userEvent }) {
    for (const [times, leave] of [
      () => pressEscape(),
      async () => {
        await userEvent.keyboard("{Enter}");
        await waitFor(() => expect(sent).toHaveBeenCalledOnce());
        answer("accepted");
      },
    ].entries()) {
      await userEvent.click(screen.getByRole("link", { name: "New role" }));
      const name = await screen.findByLabelText("Role name");
      await waitFor(() => expect(name).toHaveFocus());
      // Out of the field and back: `userEvent` reports what was typed at the first
      // blur, which otherwise is the library's, while React is rendering.
      await userEvent.keyboard("ethics{Tab}{Shift>}{Tab}{/Shift}");
      await expect(name).toHaveFocus();
      const exit = actOnExit();
      await leave();
      await exit.acted();
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      await aWhile();
      await expect(sent).toHaveBeenCalledTimes(times);
    }
  },
};

const committee = page.props.roles[3];

const LIST_REFUSED = "The capabilities field must be an array";

/** The committee's card, open to edit, answered by the story. */
function editedByHand(
  capabilities: string[],
  refusal: Record<string, string> = { capabilities: LIST_REFUSED },
): Story {
  const roles = [
    ...page.props.roles.slice(0, 3),
    { ...committee, capabilities },
  ];
  const opened = { ...page, props: { ...page.props, roles } };
  return {
    beforeEach: ({ msw }) =>
      answeredByHand(
        msw,
        "put",
        "/roles/ethics_committee",
        RolesPage,
        () => ({ ...opened, url: "/roles" }),
        refusal,
      ),
    render: () => inertiaPage(RolesPage, opened),
  };
}

const box = (name: string) => screen.findByRole("checkbox", { name });
const button = (name: string) => screen.getByRole("button", { name });
const question = (name = "Discard changes?") =>
  screen.findByRole("alertdialog", { name });
const lastSent = () => JSON.parse(sent.mock.lastCall![0]);
const closed = () =>
  waitFor(() => expect(screen.queryByRole("checkbox")).toBeNull());

/** Sent once with every capability ticked; refused, the choice stays; accepted, the card closes without asking. */
export const GrantingACapability: Story = {
  ...editedByHand(["users.audit"]),
  async play({ userEvent }) {
    await userEvent.click(button("Edit"));
    await expect(await box("See the activity trail")).toBeChecked();
    await userEvent.click(await box("Invite users"));
    await userEvent.dblClick(button("Save capabilities"));
    await expect(await screen.findByText("Sending…")).toBeInTheDocument();
    await expect(sent).toHaveBeenCalledOnce();
    await expect(lastSent()).toEqual({
      capabilities: ["users.audit", "users.invite"],
    });
    answer("refused");
    await expect(await screen.findByText(LIST_REFUSED)).toBeVisible();
    await expect(await box("Invite users")).toBeChecked();

    await userEvent.click(button("Save capabilities"));
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(2));
    answer("accepted");
    await closed();
    await expect(screen.queryByRole("alertdialog")).toBeNull();
  },
};

/** One less, then none: an empty list is sent as such, never as nothing. */
export const RevokingEveryCapability: Story = {
  ...editedByHand(["users.audit", "users.invite"]),
  async play({ userEvent }) {
    await userEvent.click(button("Edit"));
    await userEvent.click(await box("Invite users"));
    await userEvent.click(button("Save capabilities"));
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    await expect(lastSent()).toEqual({ capabilities: ["users.audit"] });
    answer("refused");
    await screen.findByText(LIST_REFUSED);

    await userEvent.click(await box("See the activity trail"));
    await userEvent.click(button("Save capabilities"));
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(2));
    await expect(lastSent()).toEqual({ capabilities: [] });
    answer("accepted");
    await closed();
  },
};

/** Nothing changed, or changed and put back, even down to none and up again: Cancel closes at once. */
export const CancellingWithoutChanges: Story = {
  ...editedByHand(["users.audit", "users.invite"]),
  async play({ userEvent }) {
    await userEvent.click(button("Edit"));
    await box("Invite users");
    await userEvent.click(button("Cancel"));
    await closed();

    await userEvent.click(button("Edit"));
    const names = ["Invite users", "See the activity trail"];
    for (const name of [...names, ...names])
      await userEvent.click(await box(name));
    await userEvent.click(button("Cancel"));
    await expect(screen.queryByRole("alertdialog")).toBeNull();
    await closed();
  },
};

/** Changed: Cancel asks. Keep editing leaves the choice and the keyboard where they were; discard closes, asked once. */
export const CancellingWithChanges: Story = {
  ...editedByHand(["users.audit"]),
  async play({ userEvent }) {
    await userEvent.click(button("Edit"));
    await userEvent.click(await box("Invite users"));
    await userEvent.click(button("Cancel"));
    await question();
    await userEvent.click(button("Keep editing"));
    await waitFor(() => expect(button("Cancel")).toHaveFocus());
    await expect(await box("Invite users")).toBeChecked();

    await userEvent.click(button("Cancel"));
    await question();
    await userEvent.click(button("Discard changes"));
    await closed();
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await expect(sent).not.toHaveBeenCalled();

    // What was discarded is gone.
    await userEvent.click(button("Edit"));
    await expect(await box("Invite users")).not.toBeChecked();
  },
};

/** Another page asks too. */
export const LeavingThePageWithChanges: Story = {
  ...editedByHand(["users.audit"]),
  async play({ userEvent }) {
    await userEvent.click(button("Edit"));
    await userEvent.click(await box("Invite users"));
    router.visit("/dashboard");
    await question();
  },
};

/** No answer: saving again sets the same list. Cancel then says that it may have been saved. */
export const SavingCapabilitiesWithoutAnAnswer: Story = {
  ...editedByHand(["users.audit"]),
  async play({ userEvent }) {
    await userEvent.click(button("Edit"));
    await userEvent.click(await box("Invite users"));
    await userEvent.click(button("Save capabilities"));
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    answer("no answer");
    await expect(await screen.findByRole("alert")).toHaveTextContent(
      "You can save again: it sets the same list.",
    );
    await aWhile();
    await expect(toasted).not.toHaveBeenCalled();
    await expect(sent).toHaveBeenCalledOnce();
    await expect(await box("Invite users")).toBeChecked();

    await userEvent.click(button("Cancel"));
    await question("Leave without knowing if it was saved?");
  },
};

const GONE = ["reports.export", "reports.read"];
const unknownGroup = () =>
  screen.findByRole("group", { name: "Unrecognized capabilities" });

/** Stored, but not in the app's vocabulary: they come ticked, by their identifier, and say what unticking does. Left ticked, the server refuses the whole list. */
export const UnrecognizedCapabilities: Story = {
  ...editedByHand(["users.audit", ...GONE], {
    E_UNKNOWN_CAPABILITY: "E_UNKNOWN_CAPABILITY",
  }),
  async play({ userEvent }) {
    await userEvent.click(button("Edit"));
    const group = await unknownGroup();
    await expect(group).toHaveTextContent("cannot be saved");
    for (const name of GONE) await expect(await box(name)).toBeChecked();

    // One of two is not enough, and nothing goes missing on the way.
    await userEvent.click(await box("reports.export"));
    await userEvent.click(button("Save capabilities"));
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    await expect(lastSent().capabilities.sort()).toEqual([
      "reports.read",
      "users.audit",
    ]);
    answer("refused");
    await aWhile();
    await expect(await box("reports.export")).not.toBeChecked();
    await expect(await box("reports.read")).toBeChecked();

    await userEvent.click(await box("reports.read"));
    await userEvent.click(button("Save capabilities"));
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(2));
    await expect(lastSent()).toEqual({ capabilities: ["users.audit"] });
    answer("accepted");
    await closed();
  },
};

/** The same in Portuguese and in the dark theme. */
export const UnrecognizedCapabilitiesPortuguese: Story = {
  ...editedByHand(["users.audit", ...GONE]),
  globals: { locale: "pt", theme: "dark" },
  async play({ userEvent }) {
    await userEvent.click(
      await screen.findByRole("button", { name: "Editar" }),
    );
    await expect(
      await screen.findByRole("group", {
        name: "Capacidades não reconhecidas",
      }),
    ).toHaveTextContent("Desmarque-as para removê-las ao salvar.");
  },
};

/** Unticked and ticked again before saving is no change; unticked, Cancel asks. Every one unticked sends an empty list. */
export const RemovingAnUnrecognizedCapability: Story = {
  ...editedByHand(["reports.export"]),
  async play({ userEvent }) {
    await userEvent.click(button("Edit"));
    // The form takes what it opened with by the first frame; no one is faster.
    await aWhile();
    await userEvent.click(await box("reports.export"));
    await userEvent.click(await box("reports.export"));
    await userEvent.click(button("Cancel"));
    await expect(screen.queryByRole("alertdialog")).toBeNull();
    await closed();

    await userEvent.click(button("Edit"));
    await aWhile();
    await userEvent.click(await box("reports.export"));
    await userEvent.click(button("Cancel"));
    await question();
    await userEvent.click(button("Keep editing"));
    await expect(await box("reports.export")).not.toBeChecked();
    await userEvent.click(button("Save capabilities"));
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    await expect(lastSent()).toEqual({ capabilities: [] });
    answer("accepted");
    await closed();
  },
};

/** Deleting: the name typed, one request however often it is pressed. Without an answer it says to check; given up, the keyboard is back on the button. */
export const DeletingARole: Story = {
  beforeEach: ({ msw }) =>
    answeredByHand(
      msw,
      "delete",
      "/roles/ethics_committee",
      RolesPage,
      () => ({
        ...page,
        props: {
          ...page.props,
          roles: page.props.roles.slice(
            0,
            sent.mock.calls.length < 3 ? undefined : 3,
          ),
        },
      }),
      { E_ROLE_HAS_MEMBERS: "E_ROLE_HAS_MEMBERS" },
    ),
  render: () => inertiaPage(RolesPage, page),
  async play({ userEvent }) {
    await userEvent.click(button("Edit"));
    const trigger = button("Delete role");
    await userEvent.click(trigger);
    const dialog = within(await screen.findByRole("alertdialog"));
    await waitFor(() =>
      expect(dialog.getByRole("button", { name: "Cancel" })).toHaveFocus(),
    );
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(trigger).toHaveFocus());

    await userEvent.click(trigger);
    await deletes(userEvent, "Delete role", "ethics_committee");
  },
};

const reviewers = {
  name: "reviewers",
  structural: false,
  capabilities: [],
  members: 0,
};
const twoRoles = {
  ...page,
  props: { ...page.props, roles: [...page.props.roles, reviewers] },
};

/** What a try without an answer told is gone with its dialog: opened again, for this role or another, it starts clean. */
export const DeletingARoleAfterAnEarlierFailure: Story = {
  beforeEach: ({ msw }) =>
    answeredByHand(
      msw,
      "delete",
      "/roles/ethics_committee",
      RolesPage,
      () => twoRoles,
      {},
    ),
  render: () => inertiaPage(RolesPage, twoRoles),
  async play({ userEvent }) {
    const [committee, others] = screen.getAllByRole("button", { name: "Edit" });
    await userEvent.click(committee);
    await userEvent.click(others);
    const triggers = screen.getAllByRole("button", { name: "Delete role" });

    await userEvent.click(triggers[0]);
    const dialog = within(await screen.findByRole("alertdialog"));
    await userEvent.type(dialog.getByRole("textbox"), "ethics_committee");
    await userEvent.click(dialog.getByRole("button", { name: "Delete role" }));
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    answer("no answer");
    await dialog.findByText("The server did not answer");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(triggers[0]).toHaveFocus());

    for (const trigger of triggers) {
      await userEvent.click(trigger);
      const again = within(await screen.findByRole("alertdialog"));
      await expect(again.queryByText("The server did not answer")).toBeNull();
      await expect(again.getByRole("textbox")).toHaveValue("");
      await userEvent.keyboard("{Escape}");
      await waitFor(() => expect(trigger).toHaveFocus());
    }
  },
};
