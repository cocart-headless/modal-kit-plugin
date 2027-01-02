# Changelog

All notable changes to Modal Kit. Versions follow [Semantic Versioning](https://semver.org/).

## 1.1.0 - Unreleased

### Added

- Dashboard, the first page under Modal Kit, with times shown, button clicks, quick closes and your setup at a glance.
- Needs a look finds modals that never open, overlapping modals, broken links and theme button clashes, with one-click fixes you can undo.
- Coming up shows the next 30 days of scheduled modals and where they overlap.
- Pause all modals at once, with a reason and an automatic resume time.
- Choose and reorder Dashboard panels in Screen Options, by dragging them, or with Customise on a phone.
- Short guides for the Dashboard and the modal editor.
- Optional Modal Kit widget for the WordPress Dashboard.
- Modal Kit commands in the Ctrl/⌘+K command palette.
- Settings → Dashboard for usage counts, problem checks, milestones, guides and the WordPress Dashboard widget.
- Settings → Access to choose which roles can view results, edit, publish, pause and change settings.
- Mobile layouts for every Modal Kit admin screen.
- Scroll with the page, a setting for top bars: the bar scrolls away with the page instead of staying on the screen.
- Five new styles with their own look: Alpine, Bee-eater, Koi, Moonlake and Premiere.
- Settings → Styles has a search field, to find a style by name.
- Importing modals copies their images into your Media Library, so they no longer load from the site the file came from. Untick “Copy images to the Media Library” in Settings → Tools to leave them where they are.

### Changed

- Display rules are in five sections, so each is short: Where it shows, How often it shows, Devices and browsers, Start and end dates, and Visitors. Saved rules are unchanged.
- Settings page rebuilt, with search, a save bar, a live preview and clearer layout icons. Every setting is kept.
- Loading states that keep the page steady while numbers load.
- Settings → Display: the layout sizes are easier to read, and the preview stays in view while you scroll.
- Settings → Updates opens with a card that says whether Modal Kit is up to date and when it last checked.
- The template picker shows each template's layout as a badge with its icon, over the template's picture.
- The Modal block has the Modal Kit mark as its icon, so it is easier to spot in the editor.
- The Modal block's Styles tab picks a style from a menu instead of a wall of tiles, with filters for theme styles, Modal Kit styles and your own. Hovering or arrowing through it still previews each style.
- The Accent and Fonts choices have a line between each option, like the block editor's Color panel.
- Modal Kit's own styles use one spacing scale: the padding, widths, gaps and the close button's place are the same for each kind of modal. Split modals are wider, so their text has more room, and videos fill their panel with the close button just above. Styles that follow your theme don't change.
- A Video block with no video yet shows an outlined frame with a play mark, instead of empty space.
- Video modals with a style that follows your theme put the close button 8px above the player's corner, as Modal Kit's own styles do, and the player fills the panel (#20).

### Fixed

- A bar that scrolls with the page no longer moves what you are reading when it closes in Firefox, or when its height changes (#43).
- Dashboard, Needs a look: every time is in the site's time zone (#31), and “Goes live” counts days on the calendar, with “today” and “tomorrow” (#30).
- Dashboard, Coming up: long modal names show in full on phones (#29).
- The template picker opens faster. Previews are drawn as you scroll to them, not all at once.
- Importing a style no longer says Georgia and system fonts are missing.
- Importing a style now says when a font is in your Font Library but turned off.
- A bar that opens by itself while the page is scrolling to a link no longer sends the page back to the top.

### Privacy

- Usage counts store no personal data and set no cookies. They can be turned off in Settings → Dashboard.

### Developers

- `POST /modal-kit/v1/import` takes `images` (default `true`) and returns `images.copied` and `images.failed`.

## 1.0.5 - Unreleased

### Fixed

- A video file played in the video lightbox fits its player. A file larger than the player ran off the screen.
- A Cover beside the text of a split modal fills its half of the modal, whatever its minimum height. A tall one made the modal scroll past its text.
- With Modal Kit Pro, a modal in an A/B test keeps its layout: a split modal keeps its two halves, a full-screen modal its centered column, and a bar its row.
- A modal with the Inline panel layout that opens by itself no longer scrolls the page down to it. Only a link or a button to the modal does.
- With Modal Kit Pro, the template picker's preview stays in view as you scroll. Choosing a template far down the list showed an empty panel.
- Outline buttons keep your theme's outline style when they come before any filled button in the modal. On pages without a button of their own, they showed WordPress's default instead: a thicker border and less padding.
- Editorial style: filled buttons stand out from the panel on themes whose buttons are the same color as their text, such as Twenty Twenty-Five. Only the button's label could be seen.
- In the editor, an image in a split modal fills its half, as it does on your site.
- The Editorial style and the Full screen layout are solid on themes whose text color is see-through, such as Ipsum, the default theme in WordPress 7.2.
- Fixed styles: blocks in an A/B test's variant get the style's spacing and muted text color, as they do in any other modal.
- In Firefox, a modal that covers the page and opens while the page is scrolling to a link no longer stops the scroll part way.
- On a phone, the template picker is one column: the categories and filters are rows that scroll sideways, the templates take the full width, and with Modal Kit Pro the preview sits above the buttons. The desktop columns left only a strip of each template on the screen.
- Screen readers announce the choices for accent color, fonts, layout options and video shape once, as choices. They were also marked as toggle buttons.
- The one-time note about Pro on the modal list says how many modals are live. It said three, however many there were.
- Modal Kit's blocks no longer offer “Transform to” Columns, Details or Group, which only wrapped them. Grouping them from the block's options menu still works.
- Accessibility panel: the note under Reset to defaults no longer touches the button.

### Changed

- The block inserter has a Modal Kit category for Modal Kit's blocks, and Pro's. It comes first when you edit a modal.

## 1.0.4 - 2026-12-25

### Fixed

- A style's custom accent, its button color, takes any theme color, as the overlay does. Colors a theme writes as a variable, a name or a mix were ignored.
- Settings → Styles: a selected style's checkbox shows its tick.
- In the video lightbox, captions, links, buttons and the Close label use the style's dark colors, so they can be read on the dark backdrop in every built-in style.
- In Modal Kit's own styles, blocks inside groups, rows, columns, forms and steps use the style's spacing instead of the theme's, so text is spaced the same in every layout.
- Split modals with the photo on top, as they are on phones, have no gap above the photo when the text is short.

## 1.0.3 - 2026-12-12

### Fixed

- With Modal Kit Pro active, opening the editor on a template (such as the video block's "Turn it into a modal") no longer stops with an error.
- Settings → Display: the size choice is announced as a choice, and the preview can't take keyboard focus from the settings.
- On phones, the Pro notes under a button's Action open below the button, where they can be read and dismissed.

## 1.0.2 - 2026-11-28

### Fixed

- Buttons and links in modals call WordPress's `withSyncEvent()` where they stop the browser's default action, as WordPress now asks.

## 1.0.1 - 2026-11-27

### Fixed

- The Soft style keeps its rounded corners on themes that set button corners to 0.
- The Soft style keeps the room for the close button and each layout's own spacing.
- In the Editorial style, headings, outline buttons and focus rings stay visible on themes that set their own colours for them.

## 1.0.0 - 2026-11-27

- First release: modals made of blocks. Popups, slide-ins, bars, drawers, full-screen takeovers, bottom sheets, inline panels and a video lightbox, built with the core blocks you already use.
