---
name: nando-design
description: How Nando's screens are built and styled: themes and tokens, the shell's building blocks, React Aria with Tailwind, motion, Japanese text. Use when building or restyling a screen, Home Card, Settings Section or sheet, or adding a Module.
---

# Nando design

Nando looks like an iPhone app: large titles, grouped inset lists, a bottom tab bar, bottom sheets. Paths are relative to the repo root.

## Building a screen

1. **Theme.** The screen sits in its theme already: the shell puts Core's screens in `theme-paper` and a Module's screens, its tile on the Modules screen, the tab bar over its screens and its Home Cards in that Module's `theme`. Colour everything with the token utilities below and nothing else.
2. **Nothing scrolls sideways on a Main Tab Screen** (Home, Modules, Settings), not even a Home Card's carousel: a sideways swipe there moves between them (ADR 0019). Put a carousel on its Module's screen. Whether a Module's screens may scroll sideways isn't decided.
3. **Compose** from the building blocks. A screen is a `ScreenHeader`, then `SectionHeader` + `GroupedList` pairs, then actions as `Button`s; choices in a sheet are a `Sheet`. Reach for an ad-hoc style only for what the blocks don't cover, and when two screens need the same thing, make it a block in `src/core/ui/`.
4. **Check** every screen you touched with the `pr-media` skill at 402×874 (iPhone 17), in light **and** dark: for dark, start the shot with `await page.emulateMedia({ colorScheme: 'dark' })`. Done when every changed screen, in every state, has a light and a dark shot that you have opened and that reads well: text legible on its background, nothing under the tab bar or the status bar.

## Themes and tokens

A **theme** is a palette plus a display font, applied by a class on a container and switched for dark by the `dark` class that Appearance (see the glossary) puts on `<html>`. The values live in `src/index.css`, the single source of truth; this is what each token is for:

| Token | Tailwind | Use |
| --- | --- | --- |
| bg | `bg-bg` | screen background |
| surface | `bg-surface` | lists, cards, sheets, the tab bar (at 80%) |
| ink | `text-ink` | main text |
| sub | `text-sub` | secondary text, section headers, footers |
| line | `border-line`, `divide-line` | hairline separators (0.5px) |
| fill | `bg-fill` | tiles, steppers, quiet buttons, segmented-control track |
| accent | `bg-accent`, `text-accent` | the main action, links, the current tab |
| accent-ink | `text-accent-ink` | text on accent |
| display font | `font-display` | large titles and other display text |
| display font for Japanese | `--display-font-ja` (optional) | Japanese text (`lang="ja"`) in or on `font-display`; the display font when a theme has none |

Calories adds `board`, `board-ink`, `board-sub`, `board-track` (the walnut board: the Day view's summary and the Home Card), `bar-fill` and `warn-bar` (over the Daily Limit). On the board, `on-board` has `ink`, `sub` and `fill` read the board's own, so blocks such as `LoadProblem` and `CardHeader` stay legible there. Money adds `optional` (ochre), Optional spending beside Essential's accent in its bars and charts, and `optional-ink`, the text on it. Japanese adds `level-basic`, `level-n3`, `level-n2` and `level-n1` (green, blue, purple, red: easiest to hardest), the colours of the Basic and JLPT Groups' chips. A Word's Register (nando-server's ADR 0021) is Japanese's own block, `RegisterScales` (`src/modules/japanese/register.tsx`), on the Word page and the Cards: two `role="meter"` rows, "Spoken — Written" and "Casual — Formal", each 5 segments on `fill` with the rated step in `accent` and neutral marked in `sub`, the end the Word leans to in `ink`; nothing at all for an Unrated Word. Body text is always `font-sans`, the system font.

Themes today: **Paper** (`theme-paper`, Core), **Kitchen wood** (`theme-calories`, Zen Maru Gothic display font), **Ai-zome** (`theme-japanese`, washi paper in indigo ink, Zen Maru Gothic display font, Zen Kaku Gothic New for Japanese display text) **Slate** (`theme-career`, office-calm: cool bluish-gray paper, dark-gray ink and a professional blue, minimal, the system font for display text) **Horizon** (`theme-travel`, sand and sea with a calm teal, the system font for display text), **Ledger** (`theme-money`, a ledger's cream paper with a calm money green, the system font for display text) and **Encore** (`theme-music`, a karaoke box after dark: rose-white paper with a raspberry accent, the system font for display text).

## A Module's theme and icon

Every Module brings its own theme. Its `Module` object (`src/core/module.ts`) declares:

- `theme`: its class, defined in `src/index.css` with the same token names for light and under `.dark` for dark. Fonts come from Fontsource, imported in `src/main.tsx`; the service worker keeps font files for offline.
- `icon`: one custom 24px icon in the lucide style, drawn with `Icon` from `src/core/ui/Icon.tsx` (stroke 1.8, round caps). Calories' bowl is `src/modules/calories/icon.tsx`.

Core never names a Module's theme; the shell reads it from the `Module`. On the Settings screen, a Module's Settings Section takes its theme as a **tint**: its header in the Module's accent after its icon, and its `GroupedList`s on the Module's surface with a hairline border (they draw it inside any `data-tint` ancestor). The screen around it stays Paper.

## Building blocks

All in `src/core/ui/`:

- `ScreenHeader`: 44px top bar (`back` link or a `leading` text button on the left, `actions` text buttons on the right), 34px bold display-font title, optional `overline` over it (a Word's reading) and `subtitle` under it. `HeaderLink` is a top-bar text button that opens another screen. Build `back` with `useBackLink({ to, label })` (`cameFrom.ts`) from the screen's usual back link: opened from anywhere else, it goes back there, named by that screen's title, so never list origins by hand.
- `SectionHeader`: 13px uppercase in `sub`; an `h2`. `tone="accent"` and an `icon` for a Module's Settings Section; `as="h3"` for a group within a Settings Section (such as Japanese's Review), right under the section's header.
- `GroupedList` + `ListRow`: surface, 14px corners, 0.5px separators, rows at least 52px, optional `footer`. The 16px side margins are the screen's own padding (the shell's `<main>`, or each Main Tab Screen's in the strip). Inside a `Sheet`, which is on the surface itself, its rows are on `bg`.
- `FieldRow` (`FieldRow.tsx`): a text field as a `ListRow`, its label on the left and the field right-aligned, filling the rest. A form's fields are a `GroupedList` of these; `lang="ja"` on one that takes Japanese.
- `CardHeader`, `CardLink` and `cardClasses` (`HomeCard.tsx`): a Home Card's frame (22px corners, dimmed while pressed; add the card's own colours), its header row (icon, title as an `h2`, chevron) in `sub`, and the link stretched over the whole card. Whatever else in the card must stay tappable sits above the link with `relative z-10`.
- `Notice` and `EmptyNote` (`Notice.tsx`): a note about the whole screen in a box on `fill` (`role="alert"` for a problem), and the line in `sub` that stands in for an empty list or something that isn't there.
- `Sheet`: React Aria `Modal` sliding up over a scrim, 22px top corners, grab handle, `title` as its heading. `role="alertdialog"` for one that asks before going on or says what went wrong. A sheet opened over another stacks on top of it. `useLastShown` (`useLastShown.ts`) keeps a sheet's content while it slides away after its value is gone.
- `Button`: pill, `variant="accent"` for the one main action, `quiet` (fill) for the rest; `size="large"` is full width and 50px tall, for the action that ends a screen or sheet.
- `Switch`, `SegmentedControl` (React Aria `ToggleButtonGroup`).
- `PickerRow` (label left, value right in `sub`, the whole row opens the native picker) and `Picker` (the same, inline, named by `label`): a transparent native `<select>` over the value, so a tap opens the iPhone's wheel. Use them for any pick-one-of-many value in a row.
- `saveFooter(saved, problem)` (`saveFooter.tsx`): a form's footer, "Saved." as a status or the problem as an alert, passed as the `GroupedList`'s `footer`. Validation and save errors go under the group they belong to.
- `SnapStrip` (`SnapStrip.tsx`): screens side by side in one strip the Owner swipes across, each scrolling on its own: it snaps, says which screen it's nearest (for a highlight past halfway) and which it settled on (to replace the address), follows `at` when a tap changes it, keeps screens off view `inert` and draws them as it comes near (`reach`), and with `keepsPlaces` keeps each screen's place by history entry, in the shell's `PlacesContext` (`places.ts`); a string there names the screens it shows, such as the Day view's Editable Window, so places kept for others aren't given to them. The Main Tab Screens and the Calories Day view use it; don't build another.
- `Locked` (`Locked.tsx`): something kept in place but out of use, dimmed, untappable and hidden from VoiceOver, such as a Settings form waiting for its settings to load again.
- `pillClasses` (`pill.ts`): the pill's look for the rare native `<button>` that must handle its own click, such as one asking for a permission Safari grants only within a tap's click.
- `lucideProps` (`icons.ts`): spread on every lucide icon so it is 24px, stroke 1.8, hidden from screen readers.

## React Aria and Tailwind

Interactive parts are React Aria Components (`Modal`/`Dialog`, `Switch`, `NumberField` for steppers, `ToggleButtonGroup`), styled with Tailwind utilities and their `data-[selected]`, `data-[pressed]`, `data-[entering]` states. They render native elements with native roles (a segmented control is a radio group, a switch a `role="switch"` checkbox), so tests find them with `getByRole` and `getByLabelText`; keep every control reachable that way.

- An icon-only button carries its name: `aria-label="Delete Entry"`, the icon itself `aria-hidden`.
- Touch targets are at least 44px; fields keep a 16px font so iOS doesn't zoom.
- Respect the safe areas: `env(safe-area-inset-top)` / `-bottom` on anything pinned to an edge.

## Motion

- Screen changes are View Transitions with a short slide: put `viewTransition` on every `Link` that changes screens (the tab bar, `ScreenHeader`'s back link and the Modules screen's tiles already do). Where the API is missing, the change is instant.
- The Main Tab Screens (Home, Modules, Settings) are one strip the Owner swipes across (ADR 0019, `src/core/shell/MainTabs.tsx` on `SnapStrip`): a CSS scroll-snap strip that Safari moves under the finger, each screen scrolling on its own. When a swipe settles, the address is replaced; the tab bar's highlight follows past halfway. A tab tap between them scrolls the strip instead of a View Transition, and a tap on the current tab scrolls its screen to the top. The two screens off view are drawn but `inert`. Each screen keeps its place while the Owner swipes away and back, and going back to the strip returns all three where they were; arriving afresh opens them at their tops. A form that sends everything back (Settings' General, Japanese, Career) stays `Locked` until it has loaded since its screen came on view (`useLoadedSinceOnView`), so it never saves a stale copy and Settings keeps its height.
- The Calories Day view swipes between the Days of the Editable Window (ADR 0020), on `SnapStrip` below its pinned title and Day picker. Landing on a Day, or tapping its chip, replaces the address; the picker highlights the Day the strip is nearest and scrolls the landed Day's chip to its middle. The picker scrolls on its own: a swipe on it never changes the Day. Each Day keeps its place: going back to the Day view (its screens' back links, built with `useBackLink`) returns the strip to the Day it was on, each Day where it was left. A Day older than the Editable Window shows on its own. No other Module screen swipes sideways; that waits for a second screen that wants it.
- Sheets slide up and switches slide; keep any new motion under 300ms.
- Everything is off under `prefers-reduced-motion`: `src/index.css` zeroes animations and transitions, so new motion needs nothing extra as long as it is CSS.

## Japanese text

Put `lang="ja"` on the element holding Japanese content (a Meal's name, a store), so iOS picks Japanese glyphs. Body text stays the system font, which already covers Japanese (Hiragino); a display font is for titles only.
