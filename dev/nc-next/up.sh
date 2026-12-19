#!/bin/sh
# SPDX-FileCopyrightText: 2026 NX Enhancer contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
#
# Builds the coming Nextcloud major from today's daily build, starts it on 127.0.0.1:8842 and
# enables NX Enhancer there. The app's info.xml may not list that version yet: --force is for this
# instance only, the release range stays as it is.
set -eu
cd "$(dirname "$0")/.."
compose="docker compose -f docker-compose.yml --profile next"

# the database volume may predate the instance: initdb only runs on an empty one
$compose up -d db
until $compose exec -T db pg_isready -U nextcloud -q; do sleep 1; done
$compose exec -T db sh -c "psql -U nextcloud -d nc34 -tAc \"SELECT 1 FROM pg_database WHERE datname='nc36'\" | grep -q 1 || createdb -U nextcloud -O nextcloud nc36"

NXE_NC_DAY=$(date +%F) $compose build nc36
$compose up -d nc36

occ() { $compose exec -T -u www-data nc36 php occ "$@"; }
i=0
until occ status --output=json 2>/dev/null | grep -q '"installed":true'; do
	i=$((i + 1)); [ "$i" -lt 180 ] || { echo "nc36 did not finish installing"; exit 1; }
	sleep 2
done
occ upgrade -n >/dev/null 2>&1 || true
# as on nc34/35: no welcome dialog over the pages, and the apps the tests work with. The store has
# no releases for a development version yet, so --force; an app that does not install is reported.
occ app:disable firstrunwizard >/dev/null 2>&1 || true
# Docker creates custom_apps for the mount of this app as root; the store installs there
$compose exec -T nc36 chown www-data:www-data /var/www/html/custom_apps
for app in calendar contacts deck forms music notes spreed tasks; do
	occ app:list --output=json | grep -q "\"$app\"" || occ app:install --force "$app" >/dev/null 2>&1 || echo "not available for this version: $app"
	occ app:enable --force "$app" >/dev/null 2>&1 || true
done
occ app:enable --force nxenhancer
occ status | grep -E 'version|installed'
