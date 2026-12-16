#!/usr/bin/env python3
# SPDX-FileCopyrightText: 2026 NX Enhancer contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Writes a tiny Nextcloud app store with this one app as static files into public/.

    build.py --url https://store.example.org --package build/artifacts/nxenhancer.tar.gz \
             --key nxenhancer.key --cert nxenhancer.crt

Nextcloud reads <url>/apps.json, /categories.json, /discover.json and /appapi_apps.json
(config.php: appstoreurl).
"""
import argparse
import base64
import datetime
import json
import pathlib
import re
import shutil
import subprocess
import sys
import tarfile
import xml.etree.ElementTree as ET

HERE = pathlib.Path(__file__).resolve().parent
LANG = '{http://www.w3.org/XML/1998/namespace}lang'
CATEGORIES = {
    'customization': ('Customization', 'Anpassung'),
    'dashboard': ('Dashboard', 'Dashboard'),
}


def openssl(*args, data=None):
    return subprocess.run(['openssl', *args], input=data, check=True, capture_output=True).stdout


def texts(info, tag):
    """Text of a tag by language; without a language it is English."""
    return {(e.get('lang') or e.get(LANG) or 'en'): (e.text or '').strip() for e in info.findall(tag)}


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--url', required=True, help='public address of the store, without a slash at the end')
    p.add_argument('--package', required=True, type=pathlib.Path)
    p.add_argument('--key', required=True, type=pathlib.Path)
    p.add_argument('--cert', required=True, type=pathlib.Path)
    p.add_argument('--out', type=pathlib.Path, default=HERE / 'public')
    a = p.parse_args()
    if not re.fullmatch(r'https?://[a-z0-9.:-]+(/[\w./-]*[\w-])?', a.url, re.I):
        sys.exit('--url: expected http(s)://host[/path] without a slash at the end')

    with tarfile.open(a.package) as tar:
        info = ET.fromstring(tar.extractfile('nxenhancer/appinfo/info.xml').read())
        changes = tar.extractfile('nxenhancer/CHANGELOG.md').read().decode()
    app, version = info.findtext('id'), info.findtext('version')
    cert = a.cert.read_text()
    subject = openssl('x509', '-in', str(a.cert), '-noout', '-subject', '-nameopt', 'multiline').decode()
    if not re.search(rf'commonName\s*=\s*{re.escape(app)}\s*$', subject, re.M):
        sys.exit(f'{a.cert}: the certificate is not issued for "{app}"')
    if openssl('x509', '-in', str(a.cert), '-noout', '-pubkey') != openssl('pkey', '-in', str(a.key), '-pubout'):
        sys.exit('key and certificate do not belong together')
    signature = base64.encodebytes(openssl('dgst', '-sha512', '-sign', str(a.key), str(a.package))).decode().strip()

    now = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds').replace('+00:00', 'Z')
    nc, php = info.find('dependencies/nextcloud'), info.find('dependencies/php')
    low, high = nc.get('min-version'), nc.get('max-version')
    php_spec = f'>={php.get("min-version")}' if php is not None and php.get('min-version') else '*'
    name, summary, description = (texts(info, t) for t in ('name', 'summary', 'description'))
    author = info.find('author')
    m = re.search(rf'^## {re.escape(version)}\b[^\n]*\n(.*?)(?=^## |\Z)', changes, re.M | re.S)
    file = f'{app}-{version}.tar.gz'
    entry = {
        'id': app,
        'categories': [c.text for c in info.findall('category')],
        'userDocs': '', 'adminDocs': '', 'developerDocs': '',
        'issueTracker': info.findtext('bugs') or '',
        'website': info.findtext('website') or '',
        'created': now, 'lastModified': now,
        'releases': [{
            'version': version,
            'phpExtensions': [], 'databases': [], 'shellCommands': [],
            'phpVersionSpec': f'{php_spec}.0' if php_spec != '*' else '*', 'rawPhpVersionSpec': php_spec,
            'platformVersionSpec': f'>={low}.0.0 <{int(high) + 1}.0.0', 'rawPlatformVersionSpec': f'>={low} <={high}',
            'minIntSize': 32, 'download': f'{a.url}/{file}',
            'created': now, 'lastModified': now, 'licenses': [info.findtext('licence')],
            'isNightly': False, 'signature': signature, 'signatureDigest': 'sha512',
            'translations': {'en': {'changelog': m.group(1).strip() if m else ''}},
        }],
        'screenshots': [{'url': s.text, 'smallThumbnail': ''} for s in info.findall('screenshot')],
        'videos': [],
        'translations': {lang: {'name': name.get(lang, name['en']), 'summary': summary.get(lang, summary['en']),
                                'description': description.get(lang, description['en'])} for lang in description},
        'isFeatured': False,
        'authors': [{'name': author.text, 'mail': author.get('mail') or '', 'homepage': author.get('homepage') or ''}],
        'ratingRecent': 0.5, 'ratingOverall': 0.5, 'ratingNumRecent': 0, 'ratingNumOverall': 0,
        'certificate': cert, 'discussion': '',
    }
    categories = [{'id': c, 'translations': {
        'en': {'name': CATEGORIES.get(c, (c, c))[0], 'description': ''},
        'de': {'name': CATEGORIES.get(c, (c, c))[1], 'description': ''}}} for c in entry['categories']]
    discover = [{'type': 'showcase', 'id': 'nxenhancer-test', 'order': 1, 'headline': {'en': 'Test store', 'de': 'Test-Store'},
                 'content': [{'type': 'app', 'appId': app}]}]

    a.out.mkdir(parents=True, exist_ok=True)
    for old in a.out.glob(f'{app}-*.tar.gz'):
        old.unlink()
    # the package first: apps.json must never name a file that is not there yet
    shutil.copyfile(a.package, a.out / file)
    for target, data in (('categories', categories), ('discover', discover), ('appapi_apps', []), ('apps', [entry])):
        tmp = a.out / f'.{target}.tmp'
        tmp.write_text(json.dumps(data, ensure_ascii=False))
        tmp.replace(a.out / f'{target}.json')
    print(f'{app} {version} -> {a.out} ({a.url}/apps.json)')


if __name__ == '__main__':
    main()
