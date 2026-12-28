# A task across screens

Read this when a task crosses more than one screen, passes from one person to another, or has states that change who acts. For one screen, [screens.md](screens.md) is enough. What may be decided without asking is in [SKILL.md](../SKILL.md).

## Where it starts, and what it shows

- **The goal decides the first screen.** Someone who comes to settle starts at what waits for them; to consult, at the list; to repeat the same operation, at the operation.
- **Follow each actor separately:** where they enter, what they settle, what they hand over. Each side reads whose turn it is, and a count holds only what its reader can settle.
- **Deciding needs the evidence on the same page.** Recording a decision taken elsewhere does not: that is a form with who, when and what was decided. Ask which one it is when the request does not say.

## After the action

- **Say it is done only when the server says so**, and say what was recorded.
- **Stay or go back, by the task.** Stay when the result has something to read or leads to the next piece of work. Go back to the list when the changed row tells it all.
- **The next item is offered, by name, and waits to be opened**, unless the task or a stated requirement calls for going straight on, as in one operation repeated in series. The server names it: the page does not guess it from the current one.
- **Three ends, three texts:** this selection is settled and work remains outside it (how much, with the way there); everything is settled; the filter matches nothing.
- **No answer is not a refusal.** Keep what was typed, say the result is unknown and how to check it. Sending again by itself takes a requirement, and a server that recognises the repeat.
- **It changed meanwhile** (settled by someone else, permission gone): show what stands now, say that this action was not recorded, keep the text the person wrote.

## The way back

- **Context lives in the address**, so it survives a link, a reload and the browser's Back. A page opened directly returns to the same named place, one its reader may open.
- **Keeping the context is not keeping old data.** On the browser's Back, Inertia redraws the page as it was left, without asking the server. It matters where a row offers an action that may no longer hold; a list only read may not need anything.
- **The server decides.** Every action is authorized and checked against the current state there. A hidden button protects nothing.

## On a phone, adapt the task

Adapting the screen regroups columns. Adapting the task asks what the person does with one hand and little time:

- What is done many times a day opens ready to do, with what the system already knows filled in.
- A step that only leads to another step goes away.
- The action of the moment is within the thumb's reach, before links to other areas.
- The way back says where it goes: an arrow and the name of the place.
- Try it at 360 × 400, about what a keyboard leaves: the field, its error and a failure are read whole.

A **focused task** goes further: while it is open, its actions take the place of the tab bar, and the bar returns with the previous screen. It fits a task with a beginning and an end, done on one page. It does not fit a detail that people consult or leave for other areas, and it is a choice of that page, not an option of the shells.

## The example

Journeys / Decide purchase requests, in `apps/storybook/stories/`. Copy how the two pages are composed. Who decides, that approving is final, that returning asks for a reason: those are rules of the example, not of approvals.

| File                                                                      | What it is                                       | In the app                                                    |
| ------------------------------------------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------- |
| `journeys/purchase_approval/queue_page.tsx`, `request_page.tsx`           | the pages: the part to learn from                | pages in `ui/pages/`, with the same wrappers                  |
| `journeys/purchase_approval/purchase_approval.stories.tsx`                | the states, their tests and the simulated routes | stories, plus the specs of the server ([[testing]])           |
| `journeys/purchase_approval/requests.ts`                                  | made-up data, rules and server                   | [[queries]], a policy ([[authorization]]), [[actions-events]] |
| `journeys/purchase_approval/copy.ts`, `content/purchase_requests_copy.ts` | made-up texts                                    | `t()` and the locale files ([[i18n]])                         |
| `journeys/purchase_approval/addresses.ts`                                 | made-up addresses                                | `urlFor`, `<Link route>` ([[routes]])                         |
| `content/purchase_shell.tsx`                                              | the frame of the made-up product                 | the app's shells ([[layout-shells]])                          |
