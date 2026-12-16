<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
# Changelog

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
