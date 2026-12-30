<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
# Changelog

## 1.6.0 – 2026-12-30

### Added

* Own designs as files: "Import design" beside the templates takes a CSS file from the designer or
  from another Nextcloud as a new own design and chooses it; "Export design" hands one out. Name and
  base travel in the first line, and the designer can open the file again. When a file looks like the
  new version of a design you have, the app asks whether to replace it. A button above the templates
  opens the designer on nxenhancer.de, with "Import design" beside it. Afterwards the new design is
  in view and the page says that it now applies to everyone.
* Own designs made with the designer: "Edit in the designer" opens them there with their settings.
  These travel in the part of the address that browsers never send to the website. Designs with a
  picture or typeface of your own still take the file.
* Own designs can leave their rules to the app: a design made with the designer then holds
  only its values (13 to 24 KB instead of 43 to 79) and one line that names the rules,
  `/* nxe-rules: base open */`. They stay up to date with the app. Designs that bring all rules
  themselves work as before. The parts are `base`, `liquid`, `clear`, `open`, `edge`, `knot`, `bar`,
  `cards`, `sheet`, `head`, `page`, `band`, `events` and `bold`.
* New building blocks for own designs, all optional: the open app on a round knot or with a line at
  the edge of the bar, the app bar as a floating card, apps as two cards or as a sheet, the header of
  the start page as a card or its widgets on a sheet, Today as bands instead of boxes, calendar events
  as a pale ground with a dot in the calendar's color, bold headings. They never change what is set in
  the app: size, app names, hard edge and the places of Today and Quick capture stay as chosen.
* A lens over the app bar, for designs that ask for one: a round glass a little wider than the
  bar rests on the open app, glides to the one you point at and shows its icon enlarged. For your
  own CSS: `--nxe-lens-zoom` (1 to 1.9) switches it on, the lens is `.nxe-lens`. None of the
  included designs uses it.
* App names in the rail can also appear as a label beside the icon, which then stays as it is:
  "On hover, as a label" in the settings. Designs can ask for it with
  `--nxe-rail-names: tag`; it counts as long as "On hover" is set. For your own CSS: the label is
  `.nxe-tag__t`, its colours are `--nxe-tag-bg` and `--nxe-tag-ink`.
* Today can stand in the header of the start page: the day as a track across it, filled up to
  now, with the events below. It stays a widget until someone chooses "In the header" – the
  administration for everyone (and can lock it), each person in the settings or under
  "Customize widgets". For your own CSS: `.nxe-hero .nxe-rb__track` and `.nxe-hero .nxe-rb__ev`.

### Changed

* Design settings: "Customize this template" stands right below the chosen template. It opens the
  designer with that template, or makes a copy to change with your own CSS; the template itself is
  never touched. An own design is edited right below its card. This replaces the card "Own design"
  and the choice "Starts from", which is now the template you came from and can be changed under
  "Advanced". Designs made with the designer always stand on Wolkenblau, on which they are drawn,
  and keep their CSS folded.
* Design settings: the pictures of the designs show day and night side by side, with the scene of the
  template. Before, most templates looked almost black there, though they are light by day. A line
  above them says that the choice applies to everyone right away.
* Starting apps per group: the page says that they are only a starting point, and where Nextcloud
  blocks an app. The descriptions claimed that single modules can be limited to groups; that is true
  for the whole interface only.
* Own designs: choosing another design asks first when there are unsaved changes; until now what was
  typed was gone without a word. It also survives a look at another module, what the server refuses
  stays in the field, and the browser asks before the page is left.
* Quick capture stands in the header of the start page, where "Upload" was: an upload there gave no
  hint where the file would end up. The widget can be moved back among the others in the same place
  as Today. Dropping files on the header no longer uploads them.
* The start page uses wide windows: its content grows to 1800 pixels (before: 1280), the widgets
  grow with it.
* A new event from Quick capture or the palette shows in Today at once.
* Today marks the event that is running with a frame in the color of the current time, in every design,
  and says so to screen readers. In the header, events that are over have only an outline left. For your
  own CSS: `.nxe-rb__ev.is-now`, and `--nxe-done` on it holds how much of it has passed.
* The calendar is calmer in every design: fine lines, today only tinted, days of other months
  without a grey block, titles of events before their times and longer ones cut off less often.
* The start page is there at once when you come back to it: widgets, also those of other apps,
  and the header show their last content and are brought up to date in the background. The
  content is kept in the browser tab only, for at most twelve hours, and is gone after logging
  out and as soon as the session has ended. The widgets for administrators (logs, security) are not kept.
* Pages load faster: two kinds of rules made the browser look through the whole page again on
  every change. Files is there about a second earlier on a small computer; designs saved with
  earlier versions profit as well. For your own CSS: ask `html[data-nxe~="rail"]` instead of
  `html:has(meta[name="nxenhancer-shell"][content~="rail"])`; the old way still works.
* Nothing moves any more while the start page loads: every row keeps the height it had last
  time free for its cards, whatever widget they show. The browser remembers numbers only, until
  you log out.
* Quick capture: one frame instead of two around the field, and a small round button that
  appears once there is text instead of the wide "Enter" key. The message that an entry was saved
  fades out after eight seconds, but not while you point at it; errors stay.
* Cards that reach below the window fade out softly instead of ending exactly at its edge.
* App names that unfold in the rail replace the marks of the app (dot, number, active mark)
  instead of lying on top of them. For your own CSS: `.is-named` and `.is-pointed` on the
  entry, `.is-active` on the name.
* For your own CSS: the entry last used in the navigation of an app carries `data-nxe-at` for
  0.7 seconds, its list `data-nxe-held`. A design can let its mark glide there without the
  mark jumping back on headings or free space.
* The app bar stands in the page before the scripts of the app run, instead of after them, and
  can be used right away. Our own scripts come in 8 files instead of 28.
* Changing pages is calmer in every design: the page you leave stays in the picture for
  up to a second and the app bar until its successor is ready, instead of an empty frame. Browsers without
  page transitions and people who asked for less motion see the change as before.
* Each of the six designs is about 7 KB smaller: rules that were written twice or cancelled
  each other out are gone. Colours, pictures and fonts are the same.
* Design templates share one frame now and only bring their own scenes and colors. Nothing
  changes in their look; corrections reach all of them at once.
* The fonts of the templates are files of the app instead of being embedded in the
  stylesheet: browsers keep them when the design changes, and the stylesheet of a template
  with its own fonts is 35 to 58 % smaller. Own designs can use these fonts by name,
  and Montserrat as well.
* Today: the bar grows for everything that begins or ends today outside of its hours. An event
  across midnight counts only with its end that is today, runs to the edge of the bar and names
  the other day. An event over several days no longer stretches the bar to 24 hours; on the days
  in between it stands in the all-day line, which now says until when something lasts.

### Fixed

* Privacy: recently opened pages no longer keep what somebody typed. Apps put search terms or a whole
  prepared mail into the address; now only the folder and the open file stay, and pages of a search are
  not remembered. Entries kept by earlier versions are shortened as well.
* Phones in languages read from right to left: Today opens at the current time, not at the evening.
* The logo in the app bar no longer blinks when changing apps: a logo that is shown in the color of
  the bar had its own colors for a second on every page, and was darker while the pages changed.
* The page names the web app of the whole cloud before it has finished loading, no longer only once
  everything stands. Until then browsers could offer to install the open app alone ("Dashboard").
* Own designs with the rules of the app: apps that are only a frame, such as Element, were covered
  by the empty sheet that stands in while an app loads.
* Own designs: menus have one outline instead of two with different corners, their entries follow
  the corners of the menu, the keyboard focus stays inside, and the search in a selection has no
  second field around it. The date of overdue tasks is readable on dark designs.
* Phones: the number of notifications in the "More" sheet was white on a pale red.
* Phones: the cards of the start page no longer move when the header gets its content.
* Quick capture and the palette read when an event ends: "Team tomorrow 2-3:30 pm", "14 bis 16 Uhr",
  "24.12.-27.12.", "Friday 9:00 to Sunday 17:00". Before, such events were saved for the whole day
  or for one hour. "4 pm" and "15.30 Uhr" count as times as well, "3:30 pm" is no longer at night,
  and an event without a day says that it will be saved for today, all day.
* Phones: the bar at the bottom has its apps at their places at once. When changing apps it first
  showed "More" alone and lit up, then the apps in other widths.
* Phones: the calendar's editor fits the screen. Guests with long addresses made it wider than
  the window, and a strip at its top stayed empty.
* "Edge below the header" now works with own designs as well, also when they name an edge
  themselves.
* The high contrast themes of Nextcloud stay readable with every design when the device is set the
  other way round, for example "Dark high contrast" on a light device: the navigation had white text on
  a pale ground. All colours of the design now come from the contrast theme, without a picture.
* New tasks from the palette and from Quick capture go to the default list chosen in Tasks, events
  to the default calendar, instead of simply the first one (#8). The message names the place.
* Events created there carry the time zone, the one chosen in Calendar or that of the device; they
  were written in UTC, so a series made of one moved by an hour with daylight saving time (#7).
* Cards from Quick capture always went to the first board, for many the welcome board of Deck. The
  board is now named while typing and can be chosen in the menu; the choice is remembered.
  A card due “today” is due at the end of the day and no longer overdue at once.
* The hint for the next entry in Quick capture was covered by the message about the last one; icons
  in the menus of Quick capture and Continue stand in line with their text.
* App names that unfold in the rail look like the design they belong to: with designs of the
  designer they were white menu panels with the corners of a card. They now take corners and
  colour from the rail and the edge from the buttons, also for the active app, and no text shines
  through. Designs that leave their rules to the app get this by themselves; the others have to be
  saved again from the designer.
* Files, with own designs from the designer: the summary below the list (number and size) lies on
  the glass like the list itself, no longer on a white box.
* Own designs are checked twice when they are saved: as they were sent and as they will be served.
  CSS that ends inside a comment, a text or `url()` is refused with a reason.
* The small pictures of own designs in the administration did not match their CSS: they took the
  colours of the dark look and missed ground, bar, cards and background picture.
* Tasks and other apps that move the page themselves: the background picture was missing
  behind the rail.
* All apps, opened from the personal start page: the app tiles were squashed, their icons lay
  in flat ovals. Two parts of the app used the same class name.
* Opening a text file in the six designs: the file list no longer shines through the header
  of the viewer.
* Calendar in the six designs: back, period and forward are one control instead of three
  boxes, and days of the months before and after are only hinted at.
* Files on phones: the "New" button lay behind the app bar and could not be reached. It now
  floats above the bar (and above the mini player) at a size for a thumb.

## 1.5.0 – 2026-12-21

### Added

* Phones and tablets: the app bar follows the way the device is held. Upright it lies at the
  bottom, on its side it stands at the side with the app names. It shows as many pinned apps
  as fit with a comfortable size for a finger and "More" for everything else.
* "More" opens a sheet with all apps, search, shortcuts, notifications, contacts and the
  account. Notifications, contacts and the account are Nextcloud's own menus, opened from
  there; the number of unread notifications shows on "More".
* While the on-screen keyboard is open the bar steps aside. In apps that fill the whole frame,
  such as an office editor, it can be hidden from "More"; a grip at the edge brings it back.
* One installable app for the whole cloud: its own web app manifest starts on the personal
  start page, covers every app and offers the pinned apps as shortcuts of the app icon. Its
  icons are drawn as PNG from the favicon or logo of the theming, so the cloud can also be
  installed when the uploaded favicon is an SVG. Unread notifications show as a badge on
  the icon of the installed app.
* "More" offers to install the cloud as an app where the browser can (with the instructions
  for the share menu on iPhone and iPad). The hint can be closed for good on each device.
* Today widget: when the card is taller than the timeline, for example beside a taller
  widget, the free space shows time and place in the timeline, then "Coming next" and
  "Tomorrow" instead of staying empty.

### Fixed

* Today widget: events directly following each other were drawn in two rows as if they
  overlapped, and short events could reach into the next one. Events now sit exactly on
  their times, back-to-back events share a row with a small gap between them.
* With PHP 8.5, SVG icons for shared shortcuts that state their width and height were
  refused on upload.
* Design settings: the pictures of "Nextcloud default" and of own designs without a base
  showed the colours of the active design. They now show Nextcloud's colours from Theming,
  and an own design shows the colours its CSS sets.
* Own designs: their CSS lost against the template beneath it wherever the template used
  a stronger selector, so `:root { --color-primary-element: … }` changed nothing. The CSS
  of an own design and the supplement now take precedence over the template; only where
  the template uses `!important` does the own CSS need it as well. The field "Based on"
  is now "Starts from" and says so.

## 1.4.4 – 2026-12-21

### Fixed

* Announcements no longer cover parts of Nextcloud: the page moves down below the banner for
  as long as it shows, and back once a dismissible one is closed. This applies with the app
  bar (the start page lay partly under the banner) and without it (the banner lay over the
  Nextcloud header).
* Where people may not switch the enhanced interface off for themselves, the emergency
  switch `?nxe=off` now only applies to the one page view instead of lasting in the browser.
  Administrators keep the lasting way out.
* Continuing on other devices keeps nothing while it is off: with the feature switched off or
  remembering locked off by the administration, recently opened pages were still accepted
  when sent to the server directly.

## 1.4.3 – 2026-12-21

### Fixed

* Since 1.4.2 some apps left an empty band below their main area or ran under the app bar on
  phones, e.g. the ONLYOFFICE editor, opened directly or from Files. Areas an app sizes from
  the window instead of its frame are now fitted to the frame on every side, by one rule for
  all apps, also inside pages an app embeds into the frame, and apps can no longer stretch
  the frame past its edge.

## 1.4.2 – 2026-12-21

### Fixed

* Apps that pin their main area to the window lay partly under the app bar, e.g. the left
  panels of the ONLYOFFICE editor (#5). They now fill the content frame beside the bar.
  Nextcloud Office (Collabora) and Element were checked as well.

## 1.4.1 – 2026-12-19

### Fixed

* On phones the menu of the start page header could lie under the time line of "Today".
* Media that started in an app opened over the playing one (e.g. Files over Music) ended as soon
  as you went on to another app, and the paused music came back. It now goes on playing; the
  icon of its app or "Go to player" brings it back.

## 1.4.0 – 2026-12-19

### Changed

* Calmer interface on the start page and in the settings. Refresh buttons show on the card in use
  (always for touch and keyboard), empty cards say so in one quiet line, overdue tasks show since
  when instead of a bold "overdue" in every row.
* "Customize the start page": lighter rows, moving up and down shows on the row in use and also
  works with Alt+↑/↓.
* Administration: the modules are a grouped list instead of a wall of tiles; "Nextcloud default"
  names the design without template.
* Personal settings: every setting has the same row, text on the left and the switch or choice on
  the right, with shorter descriptions.

### Fixed

* While the start page loaded, Nextcloud's own dashboard and its search field flashed up for a
  moment. They now wait unseen until NX Enhancer has placed everything, and show after 3 seconds
  in any case.
* The package now names license and copyright of `appinfo/signature.json` as well.

## 1.3.1 – 2026-12-19

### Fixed

* Logging out on the stage (the frame over a playing page) left the music playing. Logging out now
  ends playback in every tab of the cloud, and the whole tab leaves, not only the frame. When the
  session ends and the stage shows the login page, the tab follows as well.
* Two players at once (for example Files and Music) played over each other. Only one plays at a
  time now: what starts pauses the others, on the stage and in other tabs. Calls in Talk are never
  paused. The page below the stage counts for the mini player only while it plays.

### Changed

* What the widgets remember now belongs to the account, not to the browser: the kind last chosen in
  Quick capture, rows hidden and activity seen in Waiting for you, and a running focus hour. These
  choices follow the person to every device and survive logging out. What older versions kept in
  the browser moves over once.
* Logging out first saves settings changed a moment before, then forgets short-lived state of the
  app in the browser; settings are never deleted.

## 1.3.0 – 2026-12-19

### Added

* **Own designs**: up to eight designs of the administration, each a template as base (or none)
  plus own CSS, chosen like a template. Switching between templates and own designs now works;
  before, custom CSS applied on top of every template. Existing custom CSS becomes an own design
  on its template once, so the look stays the same.
* "Supplement for every design": CSS that applies whatever design is chosen.
* A footer on the settings pages: version, license, source code and "Licenses and credits", listing
  the code of others in the package with license and authors, generated at build time. For the
  administration, a quiet link to support the project, read from `appinfo/info.xml`.

### Fixed

* A design changed while music plays (theme, background, template, colours of the instance) now
  reaches the page that plays as well; before, it kept the old look until it was loaded again.

* Saving a design (template, own design, supplement) shows it at once, also from the dashboard
  widget; before, the page had to be loaded again.
* Links on the settings pages had too little contrast with some templates.

### Changed

* The modules on the administration page are sorted by topic: look, navigation and search, start
  page, notices and playback. The explanation of which background counts is gone.
* One administration page, **NX Enhancer**, instead of "Interface" and the design form on Nextcloud's
  design page: a tile per module with its switch and state, the settings of the chosen one next to
  it (below it on narrow screens), who gets the interface in the head, and an address per module
  (`#design`, `#announcements`, …). Design templates show a small preview. Nextcloud's design page
  links to it. Delegating only "Theme templates and custom CSS" to a group shows that group the
  design and nothing else.
* The descriptions of the theme templates are translated.
* Every file of the package names its license and copyright (REUSE); the README credits the
  projects NX Enhancer builds on.
* Ready for the header of Nextcloud 36 (entries in a list); widget icons no longer use the colour
  filter variables that Nextcloud 36 deprecates.
* `make compat` fails on code marked for Nextcloud versions below the supported range;
  `make next-up` / `make test-next` run the coming major from Nextcloud's daily build
  (docs/COMPAT.md).
* Dependencies are checked in CI (Dependabot, `npm audit`, CodeQL); updated to their current
  versions, an unused test library removed.
* `make sign` also writes the archive signature to `build/artifacts/nxenhancer.tar.gz.sig`.

## 1.2.0 – unreleased

### Added

* “Customize the start page”: one dialog for choosing, sorting and sizing widgets, sorted by origin.
  Widgets of this app that need an app that is not enabled are shown greyed out with the reason.
* Shared shortcuts can have a picture of their own (SVG, PNG, JPEG, WebP, GIF). It is stored on the
  server as long as the shortcut exists.

### Changed

* The Tasks widget is also offered with Deck alone.

### Fixed

* The Notes widget shows the latest notes; it was always empty.
* Names with “&” or quotes are shown as they are in labels.

## 1.1.0 – unreleased

### Changed

* One background instead of two: the scene of the template lies behind the rail and the header and
  runs out below. Every template has a day and a night version.
* The edge below the header comes from the template (soft, or hard as a band of its own) and can be
  set in the administration and personally.
* Calm header: greeting, date, weather and next event; search, upload, status and more on the right;
  tabs on the lower edge.
* “Today” is split: a timeline of the day, “Upcoming events” (the next five from tomorrow on) and
  “Tasks” (overdue first, tick off right there). Saved dashboards get the new widgets next to Today.
* App names in the rail: never, on hover (the icon unfolds) or always. The old switch
  “Names under the rail icons” is carried over.
* Settings show whether a value is the default, one's own choice or locked, with a way back.
* New mini player. On desktops the cover sits at the end of the rail, with the progress around it,
  and unfolds to title and controls; on phones it is a strip above the bar. It replaces the small
  bars on the app icon: the icon of an app now always opens that app.
* Running Talk calls are in “Waiting for you”.

### Fixed

* “Remove background image” (administration) and “Plain background” (personal) work with templates.
  Order: personal choice – unless “Disable user theming” is on –, administration, template, Nextcloud.
* Music of the Music app keeps playing while switching apps; a paused player in another tab no longer
  interrupts it.
* The mini player knows “previous” and “next” of players that start before the interface (Files), and
  pauses what is really playing if a page holds several players.
* Nextcloud's own logo is readable on light headers of public pages and with the interface switched off.
* Light uploaded logos stay visible on light backgrounds.
* Templates are loaded again after they changed, also without a new version.

## 1.0.0 – unreleased

* App rail, command palette, continuous media playback, dashboard layout and widgets.
* Announcements, shortcuts (own and shared), quick actions, continue on other devices.
* Display presets: large interface, names under rail icons.
* Start apps per group.
* Theme templates incl. Wolkenblau (activated on install), custom CSS.
* German translations (du and Sie).
* Refresh button on dashboard widgets (also Mail, Calendar and other apps' widgets) and a
  refresh every five minutes.
* The "Also on the login page" switch works on the login page.
* Every default can be locked; custom CSS is checked token by token.
* Nextcloud 34 and 35.
