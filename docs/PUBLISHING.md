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

2. Open a pull request at <https://github.com/nextcloud/app-certificate-requests> that adds exactly
   one file, `nxenhancer/nxenhancer.csr`. Keep the template complete. Sign off the commit yourself
   (`git commit -s`): the rules allow only a person to do that, no tool. Name and address of the
   commit become public. Nextcloud reviews the request and posts the certificate in the pull
   request; save it as `~/.nextcloud/certificates/nxenhancer.crt`.
3. Sign in at <https://apps.nextcloud.com> and register the app id under *Register app*, with the
   certificate and this signature:

   ```sh
   echo -n "nxenhancer" | openssl dgst -sha512 -sign ~/.nextcloud/certificates/nxenhancer.key | openssl base64
   ```

## Every release

1. Version in `appinfo/info.xml` and `package.json`, date in `CHANGELOG.md`.
2. `make test` and `npm run test:e2e`.
3. Build and sign. This writes `appinfo/signature.json` into the package and prints the signature
   of the archive. The key stays on this computer.

   ```sh
   make appstore
   make sign CERT_DIR=~/.nextcloud/certificates
   ```

4. Publish exactly this file; building it again changes the signature.

   ```sh
   git tag v<version> && git push origin v<version>
   gh release create v<version> build/artifacts/nxenhancer.tar.gz --title <version> --notes "See CHANGELOG.md"
   ```

5. Enter the address of the file and the printed signature at
   <https://apps.nextcloud.com/developer/apps/releases/new>.

## Trying a package before: test store

See [tools/appstore-server](../tools/appstore-server/README.md).
