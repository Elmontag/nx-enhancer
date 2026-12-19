# SPDX-FileCopyrightText: 2026 NX Enhancer contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
#
# Collects every t()/n() text from src/ and lib/, and the descriptions of the theme templates,
# into tools/l10n/strings.json.
# Usage: python3 tools/l10n/extract.py && python3 tools/l10n/build.py
import re, os, json, sys
root = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..'))
singles, plurals = set(), set()
# t('...') / t("...") , n('..', '..'
str_re = r"'((?:[^'\\]|\\.)*)'"
for base in ['src', 'lib']:
    for dp, dn, fn in os.walk(os.path.join(root, base)):
        for f in fn:
            if not f.endswith(('.ts', '.vue', '.php')):
                continue
            s = open(os.path.join(dp, f), encoding='utf8').read()
            for m in re.finditer(r"(?<![\w.])t\(\s*" + str_re, s):
                singles.add(m.group(1).replace("\\'", "'"))
            for m in re.finditer(r"->t\(\s*" + str_re, s):
                singles.add(m.group(1).replace("\\'", "'"))
            for m in re.finditer(r"(?<![\w.])n\(\s*" + str_re + r"\s*,\s*" + str_re, s):
                plurals.add((m.group(1), m.group(2)))
            for m in re.finditer(r"->n\(\s*" + str_re + r"\s*,\s*" + str_re, s):
                plurals.add((m.group(1), m.group(2)))
# descriptions of the theme templates, translated by ThemeService
for t in json.load(open(os.path.join(root, 'themes/manifest.json'), encoding='utf8')):
    if t.get('description'):
        singles.add(t['description'])
json.dump({'singles': sorted(singles), 'plurals': sorted(plurals)}, open(os.path.join(os.path.dirname(__file__), 'strings.json'), 'w'), ensure_ascii=False, indent=1)
print(len(singles), len(plurals))
