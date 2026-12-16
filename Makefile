# SPDX-FileCopyrightText: 2026 NX Enhancer contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
#
# make build     – clean production build of js/ and css/
# make test      – Vitest + PHP tests (needs the dev containers) + l10n check
# make appstore  – build/artifacts/nxenhancer.tar.gz for the Nextcloud App Store
# make test-store – puts that package into the test store (tools/appstore-server), needs STORE_URL and CERT_DIR
# make l10n      – regenerate l10n/ from tools/l10n/de.py

app_name := nxenhancer
build_dir := build/artifacts
compose := docker compose -f dev/docker-compose.yml

.PHONY: build test l10n appstore test-store clean

build:
	npm ci --no-audit --no-fund
	npm run build

l10n:
	python3 tools/l10n/extract.py
	python3 tools/l10n/build.py

test:
	npx vue-tsc --noEmit
	npx vitest run
	$(compose) exec -T -u www-data nc35 php /var/www/html/custom_apps/$(app_name)/tests/php/run.php
	$(compose) exec -T -u www-data nc34 php /var/www/html/custom_apps/$(app_name)/tests/php/run.php

appstore: l10n build
	node tools/compat-report.mjs --check
	rm -rf $(build_dir) && mkdir -p $(build_dir)/$(app_name)
	cp -r appinfo css img js l10n lib templates themes LICENSES README.md CHANGELOG.md $(build_dir)/$(app_name)/
	cp COPYING $(build_dir)/$(app_name)/
	find $(build_dir)/$(app_name)/js $(build_dir)/$(app_name)/css \( -name '*.map' -o -name '*.map.license' \) -delete
	rm -rf $(build_dir)/$(app_name)/themes/src
	tar --sort=name --owner=0 --group=0 --numeric-owner -czf $(build_dir)/$(app_name).tar.gz -C $(build_dir) $(app_name)
	@echo "→ $(build_dir)/$(app_name).tar.gz"

test-store:
	@test -n "$(STORE_URL)" -a -n "$(CERT_DIR)" || { echo "usage: make test-store STORE_URL=https://… CERT_DIR=…"; exit 1; }
	python3 tools/appstore-server/build.py --url $(STORE_URL) --package $(build_dir)/$(app_name).tar.gz --key $(CERT_DIR)/$(app_name).key --cert $(CERT_DIR)/$(app_name).crt
	@test ! -e $(CERT_DIR)/test-ca.crt || install -m 644 $(CERT_DIR)/test-ca.crt tools/appstore-server/public/

clean:
	rm -rf build js css
