# Changelog

All notable changes to Modal Kit. Versions follow [Semantic Versioning](https://semver.org/).

## Unreleased

### Fixed

- A video file played in the video lightbox fits its player. A file larger than the player ran off the screen.
- A Cover beside the text of a split modal fills its half of the modal, whatever its minimum height. A tall one made the modal scroll past its text.
- With Modal Kit Pro, a modal in an A/B test keeps its layout: a split modal keeps its two halves, a full-screen modal its centered column, and a bar its row.
- A modal with the Inline panel layout that opens by itself no longer scrolls the page down to it. Only a link or a button to the modal does.
- With Modal Kit Pro, the template picker's preview stays in view as you scroll. Choosing a template far down the list showed an empty panel.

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
