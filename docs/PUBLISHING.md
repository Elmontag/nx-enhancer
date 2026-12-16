<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
# Publishing in the Nextcloud App Store

## Once: certificate and registration

1. Create key and request. The key stays on your computer; make a backup of it.

   ```sh
   mkdir -p ~/.nextcloud/certificates && cd ~/.nextcloud/certificates
   (umask 077; openssl req -nodes -newkey rsa:4096 -keyout nxenhancer.key -out nxenhancer.csr -subj "/CN=nxenhancer")
   ```

2. Open a pull request at <https://github.com/nextcloud/app-certificate-requests> that adds
   `nxenhancer/nxenhancer.csr`, with a link to this repository. Save the answer as
   `~/.nextcloud/certificates/nxenhancer.crt`.
3. Sign in at <https://apps.nextcloud.com> and register the app id under *Register app*, with the
   certificate and this signature:

   ```sh
   echo -n "nxenhancer" | openssl dgst -sha512 -sign ~/.nextcloud/certificates/nxenhancer.key | openssl base64
   ```

## Every release

1. Version in `appinfo/info.xml` and `package.json`, date in `CHANGELOG.md`.
2. `make test` and `npm run test:e2e`.
3. Push the tag `v<version>`. GitHub builds the package and creates a draft release; publish it.
4. Download the package **from the release** and sign exactly that file:

   ```sh
   openssl dgst -sha512 -sign ~/.nextcloud/certificates/nxenhancer.key nxenhancer.tar.gz | openssl base64
   ```

5. Upload at <https://apps.nextcloud.com/developer/apps/releases/new> with the address of the file and
   the signature.

## Trying a package before: test store

See [tools/appstore-server](../tools/appstore-server/README.md).
