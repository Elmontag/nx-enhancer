# SPDX-FileCopyrightText: 2026 NX Enhancer contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
#
# Writes l10n/de.{js,json} (du) and l10n/de_DE.{js,json} (Sie) from tools/l10n/de.py.
# Fails if a text has no translation.
import json, sys, importlib.util, os
here = os.path.dirname(__file__)
spec = importlib.util.spec_from_file_location('de', os.path.join(here, 'de.py')); de = importlib.util.module_from_spec(spec); spec.loader.exec_module(de)
strings = json.load(open(os.path.join(here, 'strings.json')))
out_dir = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '../../l10n')
missing = [s for s in strings['singles'] if s not in de.DE]
missing_p = [p[0] for p in strings['plurals'] if p[0] not in de.PLURALS]
if missing or missing_p:
    print('MISSING', missing, missing_p); sys.exit(1)
stale = [k for k in de.DE if k not in strings['singles']]
if stale: print('unused (ok):', len(stale))
def table(formal):
    t = {}
    for s in strings['singles']:
        t[s] = (de.DE_FORMAL.get(s) if formal else None) or de.DE[s]
    for sing, plur in strings['plurals']:
        t['_' + sing + '_::_' + plur + '_'] = de.PLURALS[sing]
    return t
for lang, formal in (('de', False), ('de_DE', True)):
    tr = table(formal)
    pf = 'nplurals=2; plural=(n != 1);'
    json.dump({'translations': tr, 'pluralForm': pf}, open(os.path.join(out_dir, lang + '.json'), 'w'), ensure_ascii=False, indent=1)
    with open(os.path.join(out_dir, lang + '.js'), 'w') as f:
        f.write('OC.L10N.register(\n    "nxenhancer",\n    ' + json.dumps(tr, ensure_ascii=False, indent=1) + ',\n"' + pf + '");\n')
print('ok', len(strings['singles']), len(strings['plurals']))
