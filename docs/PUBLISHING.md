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
3. Merge to `main`, then build and sign the package on the computer with the key. The result
   goes into a draft release `v<version>`: `nxenhancer.tar.gz`, `nxenhancer.tar.gz.sig`
   (signature for the App Store) and `nxenhancer.tar.gz.sha256`. Not every version has to become
   a release.

   `make appstore`, then `make sign CERT_DIR=~/.nextcloud/certificates`. This
   writes `appinfo/signature.json` into the package and prints the signature of the archive (also
   in `build/artifacts/nxenhancer.tar.gz.sig`). Publish exactly this file; building it again
   changes the signature.

4. Write the changelog into the draft and publish it on GitHub (this creates the tag).

5. Enter the address of the file in the release and the content of `nxenhancer.tar.gz.sig` at
   <https://apps.nextcloud.com/developer/apps/releases/new>.

## Dependencies

Dependabot opens pull requests for updates (weekly, security fixes at once); CI checks each of
them: types, lint, unit tests, package, licences and `npm audit` (nothing known in what ships,
nothing high in the tools). CodeQL looks at our own code. A change of packages counts like a
change of code: before merging it, also run `make test` and `npm run test:e2e` on both
instances, and check the credits (`js/nxenhancer-credits.json` is written by the build).

## Trying a package before: test store

See [tools/appstore-server](../tools/appstore-server/README.md).
