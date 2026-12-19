# SPDX-FileCopyrightText: 2026 NX Enhancer contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
#
# The coming Nextcloud major from Nextcloud's daily build of master, on the official image of the
# newest release (same PHP, same entrypoint). For early warning only, never for a release decision:
# master changes every day. Rebuild with `make next-up` to follow it.
FROM nextcloud:35-apache

ARG NC_DAILY=https://download.nextcloud.com/server/daily/latest-master.tar.bz2
# no cache of the download between days
ARG NC_DAY=unset
# release key of Nextcloud, as in the official image
ARG NC_KEY=28806A878AE423A28372792ED75899B9A724937A

RUN set -eu; \
	apt-get update -qq; apt-get install -y -qq --no-install-recommends gnupg dirmngr >/dev/null; \
	cd /tmp; \
	curl -fsSL -o nc.tar.bz2 "$NC_DAILY"; \
	curl -fsSL -o nc.tar.bz2.asc "$NC_DAILY.asc"; \
	export GNUPGHOME="$(mktemp -d)"; \
	gpg --batch --keyserver keyserver.ubuntu.com --recv-keys "$NC_KEY"; \
	gpg --batch --verify nc.tar.bz2.asc nc.tar.bz2; \
	rm -rf "$GNUPGHOME" nc.tar.bz2.asc; \
	apt-get purge -y -qq gnupg dirmngr >/dev/null; rm -rf /var/lib/apt/lists/*; \
	# the image's own config (custom_apps, Redis, …) stays, the code is replaced
	mv /usr/src/nextcloud/config /tmp/image-config; \
	rm -rf /usr/src/nextcloud; \
	tar -xjf nc.tar.bz2 -C /usr/src; \
	cp /tmp/image-config/*.config.php /usr/src/nextcloud/config/; \
	rm -rf nc.tar.bz2 /tmp/image-config; \
	mkdir -p /usr/src/nextcloud/data /usr/src/nextcloud/custom_apps; \
	chown -R www-data:www-data /usr/src/nextcloud; \
	grep -o "OC_VersionString = '[^']*'" /usr/src/nextcloud/version.php
