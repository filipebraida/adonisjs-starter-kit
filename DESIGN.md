# Design

What this product is for, who uses it and how it should behave. The kit ships it neutral: a derived project rewrites the first three sections for its own product and keeps the rest unless it decides otherwise. How things look and how each piece is used live on the board (`pnpm storybook`), not here.

## Purpose and audience

A starting point for web applications with accounts, roles and administration. Two audiences: **people doing their work** in it, who want the next thing to do and no surprises, and **administrators**, who find, check and correct records. Assume a mixed audience: some use it all day, some once a month, many on a phone.

_In a derived project: name the product, the roles, how often each one comes, and the one thing each must never fail to do._

## Identity

Neutral on purpose, so that another identity replaces it instead of fighting it.

- **Free to change:** colours, fonts, radius, density, logo, card or no card, the shell and its navigation, how much moves.
- **Where:** `packages/ui/src/styles/globals.css` (tokens), variants in `packages/ui`, `AppLogo`, `app/core/ui/app/navigation.ts`. A new identity should not need a change under `ui/pages`.
- **Fixed whatever the identity:** colour carries state and never stands alone (a word or an icon goes with it); destructive never reads as the primary, even when the brand is red.

## Journeys

A screen is one step of someone's task. Before drawing it, know the step before and the one after.

- **Start from what the person has to do.** Work that waits for a decision is a queue, not a table of records.
- **Coming back finds things as they were:** search, filters, sort, page, scroll.
- **Nothing typed is lost** to an error, a refusal or a wrong click.
- **Every outcome is told:** done, refused and why, still running, failed and what to do now.
- **An empty screen says which empty it is:** nothing yet, nothing matches, or nothing this person may do about it.

## Interaction

- One primary action per area. In a queue, each row is an area.
- The surface follows the intent (a link to share, a glance, a short task), never the number of fields. See the [decision guide](packages/skills/design-board/references/screens.md).
- **Esc closes the nearest context**, one at a time: the menu, then the dialog, then the edit.
- Solid destructive only on the button that finally does it; what opens the confirmation is quieter.
- Undo beats confirm when it can be undone. Confirm when it cannot.

## Mobile

- Every screen works on a phone. The behaviour adapts, the page is not squeezed: menus become a tab bar, columns regroup under the name of the row.
- Layout follows the width of the container; only the shell follows the screen.
- Every action exists on touch: nothing only on hover, nothing only by gesture.
- Controls grow for touch and stay compact for a mouse.

## Motion

- It shows where something came from or that a tap was heard. Nobody waits for it.
- Short, shorter out than in, none on what is done by keyboard all day, none on rows that search or paging replace.
- Content already on screen stays while the new one loads.
- `prefers-reduced-motion` removes movement, not information.

## Accessibility

WCAG 2.2 AA is the floor, in both themes.

- Everything works by keyboard. A dialog starts on its first field (a confirmation, on Cancel) and gives the focus back to what opened it.
- Every control has a name; an error is tied to its field.
- Long names, long e-mails and the other language are the normal case.

## Decided, not built yet

Follow these in new designs; do not claim the kit already does them.

- **Theme:** the system's, light when it says nothing, and the person's explicit choice above both. Today the default is dark.
- **Short tasks on touch** open as a bottom sheet. Today they are centred modals.
- **Solid destructive** on the final confirmation. Today it is tinted.

## Board

`pnpm storybook`, port 6006.

- **Foundations / Overview:** colour, type, spacing, icons, writing.
- **Forms / Rules**, then Inputs, Shapes, Field, Button, Actions.
- **Content / List page, States, Toasts:** how a list is laid out, what each state says.
- **Screens:** the real pages, one story per state.

Working on a screen: the [`design-board`](packages/skills/design-board/SKILL.md) skill.
