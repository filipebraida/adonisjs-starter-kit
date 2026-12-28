# Which screen, which surface

Read this when nobody has drawn the screen yet. `DESIGN.md` says what the product values; this says how to choose.

## The journey, in nine lines

Write it in the reply, in the person's language; a plain catalogue does not need it. It becomes a file only if they ask.

```
Actor:        who, how often, on what device
Goal:         what is settled when they leave
Entry:        where they come from (menu, notification, another record, a link)
Context:      what they must see to decide
Action:       the one that matters most
Alternatives: what else they may do; open when nobody said, whatever the states are
Failure:      what can go wrong, and what survives it
Success:      what changes on screen
Return:       where they go next, and what is as they left it
```

Example, "the stockroom has to pack the day's orders":

```
Actor:        packer, all day, standing, on a phone
Goal:         every order of the day is packed
Entry:        the menu, at the start of the shift
Context:      which items, how many, where each one is
Action:       mark the order as packed
Alternatives: open the order's data. Open: what happens when an item is missing?
Failure:      no answer: the marks stay, and the page says it is not known whether they were saved
Success:      the page says the order is packed, and offers the next one
Return:       the orders still to pack, same filters
```

That is a **queue**: a table of orders with "New order" would answer nobody, since a packer creates none. The missing item stays open: whether an order may leave incomplete is a rule of that company, however common the practice.

## Which screen

| The person comes to…               | Screen                                                                                                                             | Not when                                                          | In the kit                                   |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | -------------------------------------------- |
| find or consult records            | **List**                                                                                                                           | each row waits for a decision: queue                              | Screens / Users, Content / Purchase requests |
| settle what waits for them         | **Queue**: only what this person can settle, why it waits, the way to settle it. An order of urgency needs a rule from the product | consulting history: list                                          | Journeys / Decide purchase requests          |
| understand or follow one record    | **Detail**: name, state, next step, then data, then history                                                                        | three fields: the row already says it                             | no example yet                               |
| judge something against evidence   | **Review**: evidence large, decision always in reach                                                                               | the decision is obvious from the row                              | Journeys / Decide purchase requests          |
| repeat one operation many times    | **The operation itself**: ready to do, the last result in sight, the next one at hand                                              | done once in a while: a form from the list                        | no example yet                               |
| go through many, reading each      | **Master-detail**: the list stays while the item changes                                                                           | phone (two pages in sequence), or items opened once in a while    | no example yet                               |
| do once what must be done in order | **Wizard**: one question per step, back without loss                                                                               | someone who does it daily; steps that do not depend on each other | no example yet                               |
| notice what changed                | **Dashboard**: few numbers, each with its comparison and leading to its list                                                       | they have pending work: start with the queue                      | Dashboard                                    |
| keep a simple catalogue            | **CRUD**: list, create, edit, delete                                                                                               | the record has a life of its own (states, approvals)              | Screens / Users, [[crud]]                    |
| adjust something rarely            | **Settings**: reads until edited                                                                                                   |                                                                   | Screens / Settings                           |

**A CRUD is the right answer for a plain catalogue.** Do not give it states, a detail page or an approval nobody asked for.

**Every screen earns its place** by a change of goal, a context of its own, concentration, volume, an address someone needs, or another actor. A module is not a menu item, and a table is not a screen. What only makes sense inside a record lives in the record. Leave out the page that only leads to another, the auxiliary catalogue nobody asked for, and what is there for a growth nobody announced. Go through the list again after each answer: a new fact often removes a screen.

"No example yet" means building it from existing pieces as a story first. Do not create a configurable page component for it.

## Which surface

Stop at the first yes. The number of fields is not a criterion: what counts is how long the person stays and what is lost if it closes.

1. Will someone get a link to it, or come back tomorrow? **Page.**
2. Is there long writing, an attachment, data to compare, or evidence to judge? **Page.** A short reason stays beside it, on the same page.
3. Do they need what is behind it to decide? **Side panel** (`Sheet`).
4. Is it one visible value, cheap to get wrong? **Edit in place.**
5. Is it a short task with one end? **Page-modal** (`inertia.modal`): it has a URL, and the list stays behind.
6. Is it a small choice tied to a button? **Popover or menu.**

- **Irreversible:** `ConfirmDialog` with `destructive`, saying what is lost, sent by `useConfirmedRequest`. Never a popover.
- **Tabs** are parts of the same record; steps in order are not tabs.
- **Accordion** hides what most people never open, never a required field.
- **On touch**, a short task comes from the bottom of the screen; a panel becomes a page.

## The way back

- Search, filters, sort and page live in the URL. A selection does not.
- A change to one row returns to the list as it was: `backToList` (`#core/utils/back_to_list`). A creation goes to the plain list, where the new row shows.
- A form opened by its own link returns to the plain list. Never `history.back()`, never an address taken from the request as it came.
- Closing a dialog gives the focus back to what opened it: a dialog opened from a menu passes `returnFocus` (`ConfirmDialog`) or `onAfterLeave` (`ModalLink`), because the menu item no longer exists.
- A page-modal starts on its first control by itself: put the field to fill first, and set no focus.

## Kinds of empty

| Why                                                | Say                                                 | Offer                                  |
| -------------------------------------------------- | --------------------------------------------------- | -------------------------------------- |
| nothing was ever added                             | what will show here                                 | the action that fills it, as `outline` |
| nothing was ever added, and this person cannot add | what will show here and who adds it                 | nothing: no disabled button            |
| a search or filter hid everything                  | that nothing matches, and how much waits outside it | "Clear filters"                        |
| everything that waited is settled                  | that nothing waits                                  | nothing, or the way to consult         |
