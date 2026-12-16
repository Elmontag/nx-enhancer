#!/bin/sh
# SPDX-FileCopyrightText: 2026 NX Enhancer contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
#
# Creates a certificate for testing, until Nextcloud has issued the real one:
#   test-cert.sh <folder outside the repository>
# Writes nxenhancer.key, nxenhancer.crt and test-ca.crt. The key of the test authority is
# destroyed right away, so a server that trusts test-ca.crt trusts this one app certificate
# and nothing that anybody could issue later.
set -eu
umask 077
out=${1:?usage: test-cert.sh <folder>}
[ ! -e "$out/nxenhancer.key" ] || { echo "$out/nxenhancer.key exists already" >&2; exit 1; }
mkdir -p "$out"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
openssl req -x509 -newkey rsa:4096 -nodes -sha512 -days 90 -keyout "$tmp/ca.key" -out "$out/test-ca.crt" \
	-subj "/O=NX Enhancer/CN=NX Enhancer test authority (not for production)" \
	-addext "basicConstraints=critical,CA:TRUE,pathlen:0" -addext "keyUsage=critical,keyCertSign" 2>/dev/null
openssl req -new -newkey rsa:4096 -nodes -keyout "$out/nxenhancer.key" -out "$tmp/app.csr" -subj "/CN=nxenhancer" 2>/dev/null
openssl x509 -req -in "$tmp/app.csr" -CA "$out/test-ca.crt" -CAkey "$tmp/ca.key" -set_serial "0x$(openssl rand -hex 16)" \
	-sha512 -days 90 -out "$out/nxenhancer.crt" 2>/dev/null
echo "created in $out (valid for 90 days)"
