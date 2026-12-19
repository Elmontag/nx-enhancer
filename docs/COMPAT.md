<!--
SPDX-FileCopyrightText: 2026 NX Enhancer contributors
SPDX-License-Identifier: AGPL-3.0-or-later
-->

# Nextcloud versions

One code base covers the whole range in `appinfo/info.xml`. Code that differs between Nextcloud
majors is small, marked and has an end date. This page describes where that code goes, how it is
marked, and what to do when a major is added or dropped.

## Where version-specific code goes

| What differs | Where it goes |
| --- | --- |
| Selectors, element names and API paths of Nextcloud's pages | `src/shared/compat.ts`, one entry per thing |
| Styles that depend on Nextcloud's markup | next to the style they adapt, in the matching `src/shell/styles/_*.scss` |
| Server behaviour (OCP, config keys of other apps, events) | one class per area in `lib/Compat/` (for example `lib/Compat/Theming.php`) as soon as a second variant is needed; it chooses the variant once with `OCP\ServerVersion::getMajorVersion()` |

The rest of the code asks these places and never checks a version number itself.

**Ask what is there, not which version is running.** Prefer a selector that matches both
structures (`:is(old, new)`), an optional call (`?.`) or a check whether an endpoint answers. Then the
code keeps working when a backport or a minor release changes something. Only use the version number
where nothing else can tell the two apart.

## Markers

Each version-specific spot carries a comment with its range and reason:

```ts
// @nc-compat 34-35: NcAppNavigation renders its list in .app-navigation__content
// @nc-compat 36+: entries wrapped in nav.header-end > ul.header-end__items
```

- `34`: only this version. `34-35`: from 34 to 35. `36+`: from 36 on.
- The reason says what Nextcloud does there, not what our code does.
- `make compat` (or `node tools/compat-report.mjs --check`) fails on malformed markers and on **dead
  code**: a marker whose range ends below the `min-version` in `info.xml`. CI, `make appstore` and
  the unit tests run this check.

## Adding a major (example 36)

1. `make next-up` starts the coming major from Nextcloud's daily build on `127.0.0.1:8842`, then
   `make test-next` runs the Playwright suite against it. Start this early, not after the release.
2. `node tools/compat-report.mjs --review 36` lists every marker that ends at 35. For each one, check
   on the 36 instance:
   - If the old way still holds, extend the range (`34-35` becomes `34-36`, or `34+`).
   - If it does not, keep the old marker and add a marked sibling for `36+` in the same place.
3. Read the developer release notes (`developer_manual/release_notes/critical_changes.rst` and
   `deprecations.rst` in nextcloud/documentation).
4. Raise `max-version` in `info.xml`, then run the full E2E suite on all instances.

## Dropping a major (example 34)

1. `node tools/compat-report.mjs --drop 34` lists everything that becomes obsolete.
2. Raise `min-version`. `make compat` then fails until the dead code is gone, so nothing gets
   forgotten. Shorten ranges that start below the new minimum; the check prints a hint for each.
3. Remove the instance from `tests/e2e/env.ts` and `dev/docker-compose.yml`.

## Security

Code that bridges versions must not open anything up:

- No variant may skip a permission check, validation or escaping that another variant has. Adapters
  in `lib/Compat/` return the same validated types.
- A fallback only reads. It never falls back to writing through an older or unauthenticated
  endpoint.
- Selectors in `compat.ts` only find elements. Content from the page goes through the same
  checks as before (`safeUrl`, text rather than HTML).

## Branches

`main` covers the range as long as markers can bridge the differences. Only when a change cannot be
bridged (an API removed without replacement) does a `stable-ncXX` branch split off for fixes to the
older range, and `main` moves on. The App Store gives each server the newest release whose range
fits it.
