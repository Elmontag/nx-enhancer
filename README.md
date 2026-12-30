<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
# NX Enhancer

A cross-app rework of the Nextcloud interface for families and offices – without
changing what other apps do or what anybody is allowed to see.

![Start page with today's events, tasks and notes](docs/screenshots/1-start-page.png)

| Module | What people get |
| --- | --- |
| App rail | Pinned apps on the left, unread counts, new apps marked, drag and drop, keyboard. Optional names under the icons. On phones and tablets a bar that follows the way the device is held (bottom upright, side on its side) with “More” for all apps, notifications and the account; it steps aside for the on-screen keyboard. |
| Install as an app | One app for the whole cloud: a web app manifest with PNG icons drawn from the theming, the pinned apps as shortcuts and unread notifications as a badge. A hint in “More” that can be closed for good. |
| Command palette | Ctrl+K: apps, settings, shortcuts, recent pages and search across all apps. |
| Quick actions | Type in the palette: “Dentist tomorrow 10am” → event, task or note; set status; light/dark; pin the current page. |
| Shortcuts | Any page (a board, a folder, a chat) in the rail; the administration shares shortcuts with groups, with pictures of their own if wanted. |
| Announcements | Messages at the top of every app for everyone or groups, with start/end; critical ones stay until they end. The content moves down instead of being covered. |
| Continue on other devices | The palette lists the pages opened last, also on the phone or another computer. |
| Continuous playback | Music keeps playing while switching apps in the same tab; a mini player in the rail (on phones a strip above the bar) controls it. |
| Dashboard | Calm header (weather, next event, status), widget sizes, Today as a timeline, Upcoming events, Tasks to tick off, Waiting for you, Continue, Quick capture, Storage; admin widgets in their own tab. |
| Size of the interface | “Large” for touch screens and people who see less well. |
| Themes | Templates with a day and a night scene in Administration → NX Enhancer → Design (Wolkenblau is activated on install), own designs (a template plus own CSS, imported and exported as files) and a CSS supplement for every design. Background order: personal choice, administration, template, Nextcloud. |

Every module can be switched off and preset for everyone; the administration decides which
preferences people may change (“lock”) and can limit the whole interface to groups.

NX Enhancer never blocks an app. Starting apps and shared shortcuts per group are only a starting
point; every app stays within reach. To block an app, use “Limit to groups” under Apps in Nextcloud:
the server then refuses it, and NX Enhancer leaves it out of the rail, the palette and the widgets.

## Security model

* All data comes through Nextcloud's public APIs with the signed-in person's own session.
  The app adds no data access of its own and never renders HTML from data.
* Settings: three scopes (`lib/Config/Schema.php`) – ADMIN (app config, admins and
  delegated admins only), USER (own account only), PRESET (admin default with personal
  override unless locked). Every value is validated server-side (`lib/Config/Validator.php`),
  including lists of records (announcements, shortcuts) and custom CSS
  (`lib/Config/CssGuard.php` reads it token by token: no `@import`, no external addresses).
* Delegated administrators write only through this app's controllers; no key is opened to
  the provisioning API, which would skip the validation.
* Audience filtering (groups, time windows) happens on the server
  (`lib/Service/AudienceService.php`); nobody receives entries not meant for them.
* Links from settings are local paths or https only; personal shortcuts and history are
  local paths only. postMessage/BroadcastChannel messages are validated (origin and source).
* Uploaded icons (administration only) are rebuilt from a list of allowed SVG elements
  (`lib/Service/SvgGuard.php`) or drawn anew as PNG, served with a policy that forbids
  everything, only to the people the shortcut is shared with, and deleted with it.
* Emergency switch: append `?nxe=off` to any address (`?nxe=on` to undo). It lasts in the
  browser where people may switch the interface off for themselves, and for administrators;
  otherwise it applies to that one page view.

## Compatibility

Nextcloud 34 and 35. Version-dependent code is marked `@nc-compat <range>` in PHP, TS,
Vue and SCSS; `make compat` checks the markers against `appinfo/info.xml` and lists them.
How to add or drop a major: [docs/COMPAT.md](docs/COMPAT.md).

## Development

```sh
npm ci && npm run build        # js/ and css/
make test                      # vue-tsc, Vitest, PHP tests in the dev containers
npm run test:e2e               # Playwright against both dev instances (dev/docker-compose.yml)
make l10n                      # German (du + Sie) from tools/l10n/de.py
make appstore                  # build/artifacts/nxenhancer.tar.gz
make next-up && make test-next # the coming Nextcloud major (daily build) on port 8842
```

Dev environment: `dev/docker-compose.yml` (NC 34 and 35, PostgreSQL, Redis). Secrets are
generated into `dev/secrets/` (git-ignored).

## Use of AI

This app is developed with the help of an AI tool (Claude Code): code, tests, translations and
documentation. Ludwig Montag directs the work and is responsible for it. Commits with AI-assisted
content carry an `Assisted-by:` line; the first three name the tool as `Co-Authored-By:`. The project
follows Nextcloud's [AI Contribution Policy](https://github.com/nextcloud/.github/blob/master/AI_POLICY.md);
please do the same when you contribute.

Publishing: [docs/PUBLISHING.md](docs/PUBLISHING.md). Vulnerabilities: [SECURITY.md](SECURITY.md).
## License and credits

NX Enhancer is licensed under AGPL-3.0-or-later. It builds on the work of others, with thanks:

- [Vue](https://vuejs.org) and the libraries of [Nextcloud](https://github.com/nextcloud-libraries) (`@nextcloud/vue` and others)
- [Lucide](https://lucide.dev) icons, which contain parts of [Feather](https://feathericons.com)
- [floating-ui](https://floating-ui.com), [floating-vue](https://github.com/Akryum/floating-vue), [focus-trap](https://github.com/focus-trap/focus-trap), [DOMPurify](https://github.com/cure53/DOMPurify), [axios](https://axios-http.com) and smaller helpers
- The fonts Instrument Sans, Cinzel, Alegreya Sans, Almendra and Montserrat (SIL Open Font License), see [themes/FONTS.md](themes/FONTS.md)

Each built file names the code it bundles, with copyright and license, in `js/*.license`; [REUSE.toml](REUSE.toml)
covers icons, styles and fonts, and [LICENSES](LICENSES) holds every license text. The package passes
`reuse lint`.

"Nextcloud" is a trademark of Nextcloud GmbH. NX Enhancer is an independent app, not made or endorsed by Nextcloud GmbH.
