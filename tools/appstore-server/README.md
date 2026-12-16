<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
# Test store

A minimal Nextcloud app store with this one app: static JSON files and the signed package. For
trying the installation and updates on test instances before something goes to the real store.

```sh
tools/appstore-server/test-cert.sh ~/.nextcloud/certificates/nxenhancer-test   # once
make appstore
make sign CERT_DIR=~/.nextcloud/certificates/nxenhancer-test
make test-store STORE_URL=https://store.example.org CERT_DIR=~/.nextcloud/certificates/nxenhancer-test
docker compose -f tools/appstore-server/docker-compose.yml up -d               # 127.0.0.1:8833
```

Put a reverse proxy with TLS before port 8833.

## On the test instance

Nextcloud only installs apps with a certificate from its own authority, from whatever store.
Until the real certificate is there, the test instance has to trust the test authority. This
changes a file of Nextcloud: **never do it on an instance with real data.** The administration
then warns about the changed file; every Nextcloud update puts the original back.

```sh
cd /var/www/html    # folder of the Nextcloud
(echo; curl -fsS https://store.example.org/test-ca.crt) >> resources/codesigning/root.crt
```

With the real certificate (`CERT_DIR=~/.nextcloud/certificates`) this step is not needed.

Then point the instance to the store, and back afterwards:

```sh
occ config:system:set appstoreurl --value https://store.example.org
occ app:install nxenhancer        # or Apps → Customization
occ config:system:delete appstoreurl
```

While the test store is set, the instance gets no updates for its other apps. Nextcloud keeps the
list of apps for an hour; `occ app:update` sees a new version after that.

The app “App Store Switcher” sets the same value with a click. In version 1.0.5 every
signed-in account can do that, not only administrators: only use it on a test instance without
other accounts, and remove it afterwards.
