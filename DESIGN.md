# Design

What this product is for, who uses it and how it should behave. The kit ships one: a derived project rewrites Purpose and Identity for its own product and keeps the rest unless it decides otherwise. How things look and how each piece is used live on the board (`pnpm storybook`), not here.

## Purpose and audience

A starting point for web applications with accounts, roles and administration. Two audiences: **people doing their work** in it, who want the next thing to do and no surprises, and **administrators**, who find, check and correct records. Assume a mixed audience: some use it all day, some once a month, many on a phone.

_In a derived project: name the product, the roles, how often each one comes, and the one thing each must never fail to do._

## Identity

Institutional and contemporary: clear, steady, made to be used every day. Finished but not decorated; serious, never bureaucratic. One identity, which a derived project replaces with its own; it never carries two.

- **Colour has a job.** Petrol is what acts or is chosen: the primary button, the current item, the focus. State colours tell a state. The rest is close to neutral, so a screen where nothing asks for attention has almost no colour.
- **Hierarchy is size, weight and space**, before colour and lines: one title, one thing to do, the rest quieter. When two things compete, one of them is wrong.
- **Ground separates before a line does.** The strongest edge belongs to a field, because it says where to type; a card has a hairline.
- **Dense enough to compare, open enough to read.** Rows are compact and share one line; numbers align to be compared; related figures sit in one strip. A card is for something with an intent of its own, not for every number.

## Making it another product

- **Free to change:** colours, fonts, radius, density, logo, card or no card, the shell and its navigation, how much moves.
- **How:** rewrite the two sections above, then the tokens and the brand's own files. No page changes. The [visual guide](packages/skills/design-board/references/visual.md) has the order and the files.
- **Never lost, whatever the identity:**
  - Colour never stands alone: a word, an icon or a weight says the same. That includes the current page.
  - Destructive never reads as the primary, even when the brand is red.
  - One primary action per area, and a field that looks like a field.
  - The contrast, the focus and the touch size of Accessibility and Mobile below, in both themes.

## Journeys

A screen is one step of someone's task. Before drawing it, know the step before and the one after.

- **Start from what the person has to do.** Work that waits for a decision is a queue, not a table of records.
- **Coming back finds things as they were:** search, filters, sort, page, scroll.
- **Nothing typed is lost** to an error, a refusal or a wrong click.
- **Every outcome is told:** done, refused and why, still running, failed and what to do now.
- **An empty screen says which empty it is:** nothing yet, nothing matches, nothing this person may do about it, or everything done.

## Interaction

- One primary action per area, the only filled button there. In a queue, each row is an area.
- A secondary action is quieter: an outline beside the primary, no outline where several repeat, a link when it leads somewhere.
- The surface follows the intent (a link to share, a glance, a short task), never the number of fields. See the [decision guide](packages/skills/design-board/references/screens.md).
- **Esc closes the nearest context**, one at a time: the menu, then the dialog, then the edit.
- Solid destructive only on the button that finally does it; what opens the confirmation is quieter.
- Undo beats confirm when it can be undone. Confirm when it cannot.

## Mobile

- Every screen works on a phone. The behaviour adapts, the page is not squeezed: menus become a tab bar, columns regroup under the name of the row.
- Layout follows the width of the container; only the shell follows the screen.
- Every action exists on touch: nothing only on hover, nothing only by gesture.
- What touch reaches is 44px; what the eye sees may be smaller. For a mouse, controls stay compact.

## Motion

- It shows where something came from or that a tap was heard. Nobody waits for it.
- Short, shorter out than in, none on what is done by keyboard all day, none on rows that search or paging replace.
- Content already on screen stays while the new one loads.
- `prefers-reduced-motion` removes movement, not information.

## Theme

The system's, light when it says nothing, and the person's explicit choice above both. Dark is designed, not inverted: surfaces get lighter as they come forward.

## Accessibility

WCAG 2.2 AA is the floor, in both themes: 4.5:1 for text, 3:1 for the edge of a field, the focus and what a chart draws, also under the pointer.

- Everything works by keyboard. A dialog starts on its first field (a confirmation, on Cancel) and gives the focus back to what opened it.
- Every control has a name; an error is tied to its field.
- Long names, long e-mails and the other language are the normal case.

## Decided, not built yet

Follow these in new designs; do not claim the kit already does them.

- **Short tasks on touch** open as a bottom sheet. Today they are centred modals.

## Board

`pnpm storybook`, port 6006.

- **Foundations / Overview:** colour, type, spacing, icons, writing.
- **Forms / Rules**, then Inputs, Shapes, Field, Button, Actions.
- **Content / List page, States, Toasts:** how a list is laid out, what each state says.
- **Screens:** the real pages, one story per state.
- **Content / Purchase requests:** finding and consulting records.
- **Journeys / Decide purchase requests:** work that waits for someone, and a decision with its evidence.

Start a new screen from the example closest to what the person comes to do: keep simple records, find or consult, settle what waits, understand one record, decide, configure, follow, or repeat an operation. The [decision guide](packages/skills/design-board/references/screens.md) names one for each, where there is one. None is the model for every screen.

Working on a screen: the [`design-board`](packages/skills/design-board/SKILL.md) skill.
