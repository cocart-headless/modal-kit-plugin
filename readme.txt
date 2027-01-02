=== Modal Kit ===
Tags: modal, popup, slide-in, lightbox, block
Requires at least: 6.8
Tested up to: 7.2
Requires PHP: 7.4
License: GPL-2.0-or-later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Modals made of blocks: popups, slide-ins, bars, drawers, full-screen takeovers, bottom sheets, inline panels and a video lightbox.

== Description ==

Modal Kit adds one block, Modal, and lets you build everything inside it with the core blocks you already use: Group, Heading, Image, Cover, Buttons. Modals pick up your theme's colors, fonts and spacing from theme.json, and the editor shows the modal over your own homepage, exactly as visitors will see it.

Start from one of the ready-made templates, or from a blank modal, and switch templates later without losing the modal's triggers and display rules.

Every feature described here is free to use, with nothing locked or time-limited. If something doesn't work as you expect, or you have an idea, please tell us through the support form at https://modalkitwp.com/support/.

= Nine layouts, one block =

Centered dialog, slide-in corner, top or bottom bar, full-screen takeover, side drawer, split image and content, bottom sheet, inline panel and video lightbox. Each layout has a mobile behavior built in: split layouts become bottom sheets, corner slide-ins become full-width toasts, bars move to the bottom within thumb reach.

= Eleven styles =

Native, Soft and Editorial follow your theme's colors, fonts and radius. When a theme's presets are thin, Fieldnote, Harbor, Night, Alpine, Bee-eater, Koi, Moonlake and Premiere bring their own colors, type, spacing and radius, and look the same in any theme. Their accent can follow your theme's primary color or any color you pick (with a warning if it's hard to read), and they can use your theme's fonts instead of their own. Their fonts are bundled with the plugin and load only on pages that show one of these modals.

Pick a style from a menu in the block's Styles tab, previewed as you hover or use the arrow keys. Import, export, duplicate and delete styles in Settings → Styles; an imported style is checked first, and text that may be hard to read is pointed out.

= Opens when you want =

* Any link or button: point it at `#modal-autumn-sale`, or pick the modal in the normal link search.
* Page load with a delay, scroll depth, leaving the page (with a fast-scroll-up fallback on touch devices), time on site, inactivity, a URL query or hash, or a block scrolling into view.

= Polite by default =

* Show on the entire site, only on chosen pages, or everywhere except some. Find pages and posts by title as you type, or use paths such as `/shop/*` for a whole section.
* Once per visit, once every few days, or every time; stop after the visitor clicks a button, or after a set number of times.
* Desktop, tablet and mobile; browsers; a start and end date; wait for the second page view.
* Hide a modal from logged-in users, or from chosen roles, completely: not even a link opens it for them.
* A site-wide limit on automatic modals per page, and a cool-down between them.

Everything a visitor triggers is decided in their browser and remembered in localStorage. No cookies, nothing personal.

= Accessible =

Native `<dialog>` with focus moved to the heading and back to the link, the page behind made inert, Esc and click-outside to close, 44px targets and a reduced-motion fade. Each modal can change the accessible name, the first focus, the close label and more.

= Works on static sites =

Opening, showing and closing a modal never needs a request to WordPress, so sites exported with Simply Static keep working. Modal Kit adds its own script files to Simply Static exports automatically.

= Video =

A video lightbox layout for the Video and Embed blocks: the player loads when the modal opens, pauses when it closes, can autoplay muted, resume, or close when the video ends. YouTube uses youtube-nocookie.com by default, and an optional click-to-load screen means nothing loads from YouTube or Vimeo until the visitor asks. Buttons, Images and Covers can also play a video in a lightbox with no modal at all.

= Modal Kit Pro =

Multi-step modals, form blocks that send to your email service, A/B testing, a style editor, games such as spin to win, results and analytics, age gates, teasers, motion, reviews and carousel blocks, targeting by visitor, referrer, cookie, day, time and country, and template collections (including 27 popup starters) come in Modal Kit Pro, a separate add-on. This plugin contains no Pro code and nothing in it is locked or time-limited. A few places list what Pro adds; one setting hides them all.

== External services ==

Modal Kit sends nothing about your visitors anywhere. It contacts one service of its own, for updates, and a modal only contacts a third-party service when you put that service's content in it:

* **Modal Kit updates** — Modal Kit isn't on WordPress.org: it gets its updates from our package server, packages.cocartheadless.com, run by CoCart Headless, LLC. When WordPress checks for plugin updates (about twice a day), and when you open Settings → Updates, the site sends the server its address, the installed version, the release channel and the site's language, and downloads the update when you install it. No license key is needed, and nothing about your visitors is sent. Privacy policy: https://modalkitwp.com/privacy/

* **YouTube** — when a modal (or a "Play in video lightbox" link) contains a YouTube video, the player loads from youtube-nocookie.com (or youtube.com if you turn off "Use youtube-nocookie.com"). With the click-to-load screen on (the default), nothing loads until the visitor presses Play. YouTube terms: https://www.youtube.com/t/terms — Google privacy policy: https://policies.google.com/privacy
* **Vimeo** — when a modal (or a link) contains a Vimeo video, the player loads from player.vimeo.com with Do Not Track set, again behind the click-to-load screen by default. Vimeo terms: https://vimeo.com/terms — privacy policy: https://vimeo.com/privacy

Embeds you add with the Embed block also use WordPress's own oEmbed lookups, as they do anywhere else on your site.

== Source code ==

The JavaScript and CSS in `build/` are compiled with @wordpress/scripts from the human-readable source in `src/`, which comes with the plugin. The build configuration and development tools are in the plugin's repository: https://github.com/cocart-headless/modal-kit-plugin

== Credits ==

The fixed styles use Instrument Sans and Instrument Serif (Copyright 2022 The Instrument Sans and Instrument Serif Project Authors) and IBM Plex Mono (Copyright 2017 IBM Corp.), all under the SIL Open Font License 1.1. The fonts and their licenses are in `assets/fonts`; they are served from your site, never from a font service.

== Installation ==

1. Download the zip from https://modalkitwp.com/, then in WordPress go to Plugins → Add New Plugin → Upload Plugin and choose it.
2. Activate it. A short setup (two minutes, four steps) picks a starting look and polite defaults, then opens your first modal in the editor. You can skip it and run it again later from Modal Kit → Settings → Tools.
3. Add a modal from Modal Kit → Add New Modal, choose a starter, and publish. Link to it from any button with its address, shown in the Triggers panel.

== Frequently Asked Questions ==

= Does it work with my theme? =

Yes. Modals use your theme's color palette, font sizes, spacing and button radius from theme.json, so they look native in block themes such as Twenty Twenty-Five or Ollie. Classic themes work too.

= Will it slow my site down? =

The front-end script only loads on pages that print a modal, and each trigger type is a small file loaded only when a modal uses it.

= Does it set cookies? =

No. What a visitor has seen is remembered in their browser's localStorage, under keys starting with `modal-kit:`, and never leaves it.

= Can I use forms in a modal? =

You can put any block in a modal, including a form block from a forms plugin. Modal Kit Pro adds its own form blocks that send to email services.

= Does it work after a static export? =

Yes: links, triggers, rules and the video lightbox all run in the browser. Page targeting is decided when each page is exported.

= Who can create modals? =

Authors and Contributors can draft a modal. Editors and Administrators publish it, because a live modal can show on every page of the site. Developers can change this with the `modal_kit_post_type_capabilities` filter.

= Does it work on a multisite network? =

Yes. Network activate it or activate it site by site. Each site has its own modals, settings and styles, and only its own administrators and editors can manage them.

= Does a modal seen on one site count on another site in the network? =

No. Sites in subfolders of one domain share a browser's storage, so each site remembers its visitors under its own path. A modal seen on `/site2/` can still show on `/site3/`, and Reset "already seen" only resets the site you're on. Sites on their own domains or subdomains are separate anyway.

= Can a site administrator on a network add scripts to a modal? =

No. On a network, WordPress only lets Super Admins save unfiltered HTML, so a script in a Custom HTML block is removed when a site administrator saves the modal. Everything else works as normal.

= What happens when I delete it from a network? =

Each site follows its own "Delete all modals and settings when the plugin is deleted" switch under Settings → Tools, so one site can remove its data while another keeps it. Deactivating never removes anything.

= Do schedule and device rules keep a modal secret? =

No. Dates, devices, browsers and frequency are checked in the visitor's browser, which is what lets a static site use them, so a modal that targets the page is already in its HTML. A discount code in a modal scheduled for next week can be found today. To keep a modal off a page, turn it off, use page targeting, or hide it from logged-in users or roles.

= Where do updates come from? =

From modalkitwp.com's package server, not WordPress.org, and they need no license key. Updates show in Dashboard → Updates like any other plugin's. Under Modal Kit → Settings → Updates you can install them automatically, choose a release channel (stable, release candidate, beta or nightly), pause them for up to 12 weeks, or roll back to an earlier version. Every update is signed, and Modal Kit refuses one whose signature doesn't check out.

= How do I test frequency rules? =

Settings → Tools → Reset "already seen" for my browser, or add `?modal=preview` to a page to see every modal regardless of rules (editors only).

== Changelog ==

= 1.1.0 - Unreleased =
* New: Dashboard, the first page under Modal Kit, with times shown, button clicks, quick closes and your setup at a glance.
* New: Needs a look finds modals that never open, overlapping modals, broken links and theme button clashes, with one-click fixes you can undo.
* New: Coming up shows the next 30 days of scheduled modals and where they overlap.
* New: Pause all modals at once, with a reason and an automatic resume time.
* New: Choose and reorder Dashboard panels in Screen Options, by dragging them, or with Customize on a phone.
* New: Short guides for the Dashboard and the modal editor.
* New: Optional Modal Kit widget for the WordPress Dashboard.
* New: Modal Kit commands in the Ctrl/⌘+K command palette.
* New: Settings → Dashboard for usage counts, problem checks, milestones, guides and the WordPress Dashboard widget.
* New: Settings → Access to choose which roles can view results, edit, publish, pause and change settings.
* New: Mobile layouts for every Modal Kit admin screen.
* New: Scroll with the page, a setting for top bars: the bar scrolls away with the page instead of staying on the screen.
* New: Five new styles with their own look: Alpine, Bee-eater, Koi, Moonlake and Premiere.
* New: Settings → Styles has a search field, to find a style by name.
* Improved: Display rules are in five sections, so each is short. Saved rules are unchanged.
* Improved: Settings page rebuilt, with search, a save bar, a live preview and clearer layout icons. Every setting is kept.
* Improved: Loading states that keep the page steady while numbers load.
* Improved: Settings → Display: the layout sizes are easier to read, and the preview stays in view while you scroll.
* Improved: Settings → Updates opens with a card that says whether Modal Kit is up to date and when it last checked.
* Improved: The Modal block has the Modal Kit mark as its icon, so it is easier to spot in the editor.
* Improved: The Modal block's Styles tab picks a style from a menu instead of a wall of tiles, with filters for theme styles, Modal Kit styles and your own. Hovering or arrowing through it still previews each style.
* Improved: The Accent and Fonts choices have a line between each option, like the block editor's Color panel.
* Improved: Modal Kit's own styles use one spacing scale: the padding, widths, gaps and the close button's place are the same for each kind of modal. Split modals are wider, so their text has more room, and videos fill their panel with the close button just above. Styles that follow your theme don't change.
* Improved: A Video block with no video yet shows an outlined frame with a play mark, instead of empty space.
* Privacy: Usage counts store no personal data and set no cookies. They can be turned off in Settings → Dashboard.

= 1.0.5 - Unreleased =
* Fix: A video file played in the video lightbox fits its player. A file larger than the player ran off the screen.
* Fix: A Cover beside the text of a split modal fills its half of the modal, whatever its minimum height. A tall one made the modal scroll past its text.
* Fix: With Modal Kit Pro, a modal in an A/B test keeps its layout: a split modal keeps its two halves, a full-screen modal its centered column, and a bar its row.
* Fix: A modal with the Inline panel layout that opens by itself no longer scrolls the page down to it. Only a link or a button to the modal does.
* Fix: With Modal Kit Pro, the template picker's preview stays in view as you scroll. Choosing a template far down the list showed an empty panel.
* Fix: Outline buttons keep your theme's outline style when they come before any filled button in the modal. On pages without a button of their own, they showed WordPress's default instead: a thicker border and less padding.
* Fix: Editorial style: filled buttons stand out from the panel on themes whose buttons are the same color as their text, such as Twenty Twenty-Five. Only the button's label could be seen.
* Fix: In the editor, an image in a split modal fills its half, as it does on your site.
* Fix: The Editorial style and the Full screen layout are solid on themes whose text color is see-through, such as Ipsum, the default theme in WordPress 7.2.
* Fix: Fixed styles: blocks in an A/B test's variant get the style's spacing and muted text color, as they do in any other modal.
* Fix: In Firefox, a modal that covers the page and opens while the page is scrolling to a link no longer stops the scroll part way.
* Fix: On a phone, the template picker is one column: the categories and filters are rows that scroll sideways, the templates take the full width, and with Modal Kit Pro the preview sits above the buttons. The desktop columns left only a strip of each template on the screen.
* Fix: Screen readers announce the choices for accent color, fonts, layout options and video shape once, as choices. They were also marked as toggle buttons.
* Fix: The one-time note about Pro on the modal list says how many modals are live. It said three, however many there were.
* Fix: Modal Kit's blocks no longer offer “Transform to” Columns, Details or Group, which only wrapped them. Grouping them from the options menu still works.
* Fix: Accessibility panel: the note under Reset to defaults no longer touches the button.
* Improved: The block inserter has a Modal Kit category for Modal Kit's blocks, and Pro's. It comes first when you edit a modal.

= 1.0.4 - 2026-12-25 =
* Fix: A style's custom accent, its button color, takes any theme color, as the overlay does. Colors a theme writes as a variable, a name or a mix were ignored.
* Fix: Settings → Styles: a selected style's checkbox shows its tick.
* Fix: In the video lightbox, captions, links, buttons and the Close label use the style's dark colors, so they can be read on the dark backdrop in every built-in style.
* Fix: In Modal Kit's own styles, blocks inside groups, rows, columns, forms and steps use the style's spacing instead of the theme's, so text is spaced the same in every layout.
* Fix: Split modals with the photo on top, as they are on phones, have no gap above the photo when the text is short.

= 1.0.3 - 2026-12-12 =
* Fix: With Modal Kit Pro active, opening the editor on a template (such as the video block's "Turn it into a modal") no longer stops with an error.
* Fix: Settings → Display: the size choice is announced as a choice, and the preview can't take keyboard focus from the settings.
* Fix: On phones, the Pro notes under a button's Action open below the button, where they can be read and dismissed.

= 1.0.2 - 2026-11-28 =
* Fix: Buttons and links in modals call WordPress's `withSyncEvent()` where they stop the browser's default action, as WordPress now asks.

= 1.0.1 - 2026-11-27 =
* Fix: The Soft style keeps its rounded corners on themes that set button corners to 0.
* Fix: The Soft style keeps the room for the close button and each layout's own spacing.
* Fix: In the Editorial style, headings, outline buttons and focus rings stay visible on themes that set their own colors for them.

= 1.0.0 - 2026-11-27 =
* First release.

== Upgrade Notice ==

= 1.1.0 =
Adds the Dashboard, Pause all, Access and a rebuilt Settings page. Every modal and setting is kept. Usage counts start with this version and store no personal data.
