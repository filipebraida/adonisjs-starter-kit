# How it should look

Read this before composing a screen, and before giving a derived project its own look. `DESIGN.md` holds the identity and what is never lost; the board shows it running. This is how to decide.

## Composing a screen

1. **Read the Identity in `DESIGN.md`**, not the one you remember: a derived project has its own. Keep its words at hand; they settle what the rules do not.
2. **Name what the eye should find first, second and last.** First is the title or the thing waiting; second, the one primary action; last, what is there only to be consulted. If you cannot rank two things, ask which one the person came for.
3. **Start from a composition that exists**: a page of the same kind (table in [screens.md](screens.md)). Copy its order, not its subject.
4. **Choose by meaning.** Pick the variant or token whose role matches, even when another looks closer today: the values change with the brand, the roles do not.
5. **Take things away.** Remove a line, a colour or a card, and look again. What nobody misses stays out.
6. **Then the phone**, at 360px: what identifies the row, what may drop under it, what the thumb must reach. An action may move or lose its text (never its name); it may not disappear.
7. **Look at it** in both themes, in both languages, with long text.

| Doubt                                  | Decide by                                                                                                       |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Colour here?                           | Does it act, is it chosen, or does it tell a state? Otherwise neutral.                                          |
| Card, or not?                          | Has it an intent or an action of its own? Figures read together are one `MetricStrip`; a section needs no card. |
| Line, or space?                        | Space, then ground, then a line. Two of them on the same edge is one too many.                                  |
| Column, or second line under the name? | Do people compare it down the list? Column. Otherwise under the name.                                           |
| Filled, outlined, ghost or link?       | The one thing to do here, its alternative, an action that repeats, a place to go.                               |
| Smaller text to make it fit?           | No: fewer words, or fewer things.                                                                               |

## When what exists does not fit

Work down, and stop at the first that serves:

1. **Another variant or another piece** already does it. Look on the board before concluding that none does.
2. **A composition:** existing pieces in a new order. It lives in the module that needs it.
3. **A variant** in `packages/ui`: same behaviour, another role, and the role has a name that is not a colour or a size ("quiet", not "gray"). Story first.
4. **A new piece:** another behaviour. Story first. A new dialog or panel is built on `Dialog`, `AlertDialog` or `Sheet`: the focus, the motion and a close that takes no more action come with them.
5. **A token:** last. Only when several pieces must change together with the brand and no existing one moves them.

A `className` on the page may place a piece (width, grid, order). When it changes colour, height, radius, font size, shadow or motion, you are at step 3. A literal colour (`#…`, `oklch()`, `text-red-600`, `text-white`) or `text-[13px]` is never the answer.

## Contrast

`pnpm test:stories` does not fail on contrast. The Accessibility panel of the board covers text at rest, in the theme shown: look in both. It does not see the edge of a field, the focus, a hover, a chart or a switch: measure those when you touch a token or a variant.

## Making a derived project look like itself

In this order; each step is smaller when the one before is settled.

1. Rewrite Purpose and Identity in `DESIGN.md`. An identity nobody can put in words cannot be followed.
2. Change the values in `packages/ui/src/styles/globals.css`, light and dark. Which one moves what: Foundations / Overview.
3. Replace the brand's own files.
4. Look at Foundations, Content, Journeys and the Screens in both themes, and measure the contrast.

| Decision             | File                                                                                                                                          | Change                                                       | Leave                                           |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------- |
| Name and mark        | `core/ui/components/app_logo.tsx`, `core/ui/images/`, `resources/images/`, `resources/views/inertia_layout.edge`, `APP_NAME`, `VITE_APP_NAME` | text, logo, favicon, title and social tags                   | the shells, which only place `AppLogo`          |
| Palette              | `globals.css`: `:root` and `.dark`                                                                                                            | the values; neutrals in the hue of the brand                 | the names; the state colours, unless they clash |
| Type                 | `globals.css`; the font's package in `packages/ui`                                                                                            | the family, the scale, the page title                        | `Heading` and the pages                         |
| Geometry             | `globals.css`: `--radius`                                                                                                                     | one value                                                    | `rounded-*` in the pieces                       |
| Density              | `globals.css`: `--control-height`, `--spacing`                                                                                                | one or both                                                  | the 44px on touch                               |
| Pace                 | `globals.css`: `--motion-*`                                                                                                                   | the three times and the curve                                | `prefers-reduced-motion`                        |
| Surfaces             | `globals.css`: `--background`, `--card`, `--border`, `--shadow-card`                                                                          | the grounds, a hairline or a shadow                          | `Card`, `Alert`, `DataTable`                    |
| Navigation           | `core/ui/app/navigation.ts`; the shell, for another shape                                                                                     | destinations; which shell a page imports ([[layout-shells]]) | the pages' content                              |
| Theme at first visit | `core/ui/app/app.tsx` (`defaultTheme`) and the script in `inertia_layout.edge`                                                                | both together, or the first paint shows the other theme      | `ThemeProvider`, the choice already saved       |

**What tokens cannot reach**, and is changed by hand: the e-mails (`ui/emails/`, `@email.layout`: mail clients read no CSS variables), the drawings (sign-in illustration, theme thumbnails, landing images) and the mark of a third party (Google), which keeps its own colours.

One project, one identity. No switch, no preset, no component that asks which brand it is in: two products are two projects.
