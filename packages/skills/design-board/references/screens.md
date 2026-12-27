# Which screen, which surface

Read this when nobody has drawn the screen yet, or when the obvious answer is a table with "New". `DESIGN.md` says what the product values; this says how to choose.

## The journey, in nine lines

Write it in the reply, in the person's language. It becomes a file only if they ask.

```
Actor:        who, how often, on what device
Goal:         what is settled when they leave
Entry:        where they come from (menu, notification, another record, a link)
Context:      what they must see to decide
Action:       the one that matters most
Alternatives: what else they may do, and what they may not
Failure:      what can go wrong, and what survives it
Success:      what changes on screen
Return:       where they go next, and what is as they left it
```

Example, "I need a screen for the coordinator to follow the pending reviews":

```
Actor:        coordinator, every morning, computer; phone when the deadline is close
Goal:         no review expires without someone acting on it
Entry:        the home page or the deadline notification
Context:      whose review, how long it waits, when it is due
Action:       remind the reviewer
Alternatives: reassign; open the review. Cannot write it for them
Failure:      the reminder is not sent: the row stays, says why, the text is kept
Success:      the row shows "reminded today" and goes down the list
Return:       the next review in the queue, same filters
```

That is a **queue**. A table of reviews with "New review" would answer nobody: a coordinator creates none.

**Asking.** Two questions at most, together, and only about what changes the screen: who sees it, what cannot be undone, what the main object is. The rest is an assumption, listed as one ("Assumed: pending means sent and unanswered").

## Which screen

| The person comes to…               | Screen                                                                       | Not when                                                          | In the kit                |
| ---------------------------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------- | ------------------------- |
| find a record and act on it        | **List**                                                                     | each row waits for a decision: queue                              | Screens / Users           |
| settle what waits for them         | **Queue**: grouped by urgency, why it waits, the action on the row           | consulting history: list                                          | no example yet            |
| understand one record              | **Detail**: name, state, next step, then data, then history                  | three fields: the row already says it                             | no example yet            |
| judge something against evidence   | **Review**: evidence large, decision always in reach, a reason when refusing | the decision is obvious from the row                              | no example yet            |
| go through many, reading each      | **Master-detail**: the list stays while the item changes                     | phone (two pages in sequence), or items opened once in a while    | no example yet            |
| do once what must be done in order | **Wizard**: one question per step, back without loss                         | someone who does it daily; steps that do not depend on each other | no example yet            |
| notice what changed                | **Dashboard**: few numbers, each with its comparison and leading to its list | they have pending work: start with the queue                      | Dashboard                 |
| keep a simple catalogue            | **CRUD**: list, create, edit, delete                                         | the record has a life of its own (states, approvals)              | Screens / Users, [[crud]] |
| adjust something rarely            | **Settings**: reads until edited                                             |                                                                   | Screens / Settings        |

A module is not a menu item, and a table is not a screen. What only makes sense inside a record lives in the record.

"No example yet" means building it from existing pieces as a story first. Do not create a configurable page component for it.

## Which surface

Stop at the first yes. The number of fields is not a criterion: what counts is how long the person stays and what is lost if it closes.

1. Will someone get a link to it, or come back tomorrow? **Page.**
2. Is there long writing, an attachment, or data to compare? **Page.**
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

## Three kinds of empty

| Why                                                | Say                                 | Offer                                  |
| -------------------------------------------------- | ----------------------------------- | -------------------------------------- |
| nothing was ever added                             | what will show here                 | the action that fills it, as `outline` |
| nothing was ever added, and this person cannot add | what will show here and who adds it | nothing: no disabled button            |
| a search or filter hid everything                  | that nothing matches                | "Clear filters"                        |
