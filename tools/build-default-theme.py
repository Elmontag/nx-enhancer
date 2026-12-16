#!/usr/bin/env python3
# SPDX-FileCopyrightText: 2026 NX Enhancer contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Builds the default template "Wolkenblau" (themes/wolkenblau.css).

Uses the shared theme generator (tools/build-css.py of the theme project, path in
NXE_THEME_GENERATOR) for the variable blocks and chrome rules, with its own colors,
its own sky scene (themes/src/wolkenblau.svg) and no embedded fonts: Wolkenblau keeps the
system font, like Nextcloud itself.

Usage: python3 tools/build-default-theme.py
"""
import hashlib
import importlib.util
import json
import os
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GEN = Path(os.environ.get('NXE_THEME_GENERATOR', Path.home() / 'dev/nextcloud-themes/tools/build-css.py'))

spec = importlib.util.spec_from_file_location('themegen', GEN)
g = importlib.util.module_from_spec(spec)
spec.loader.exec_module(g)


# Wolkenblau ships with its own drawing; day and night versions are derived by the generator
g.svg_source = lambda key: (ROOT / 'themes/src' / f'{key}.svg').read_text(encoding='utf-8').strip()
g.font_face = lambda t=None: ''

SKY = {
    'light': dict(bg='#ffffff', chrome='#f3f7fa', hover='#e8f0f6', dark='#dfe9f1', darker='#d1dfea',
                  text='#1b2530', muted='#56636f', border='#dfe7ee', border_dark='#c3d1dc',
                  border_max='#7b8996', hairline='rgba(27, 37, 48, .08)'),
    'dark': dict(bg='#131a21', chrome='#0d1218', hover='#1b232c', dark='#222b35', darker='#2b3540',
                 text='#e5ecf2', muted='#98a6b3', border='#222b35', border_dark='#33404b',
                 border_max='#687684', hairline='rgba(229, 236, 242, .07)'),
}

THEME = dict(
    title='Wolkenblau', hero='70% 30%', subtitle='Nextcloud blue, tuned for NX Enhancer',
    ramp=SKY, plain='#0b6aa8', plain_text='#ffffff',
    font_stack="system-ui, -apple-system, 'Segoe UI', Roboto, Oxygen-Sans, Cantarell, Ubuntu, 'Helvetica Neue', 'Noto Sans', 'Liberation Sans', Arial, sans-serif",
    title_font="system-ui, -apple-system, 'Segoe UI', Roboto, 'Noto Sans', sans-serif", title_tracking='-.01em', title_weight='700',
    light=dict(p='#00679e', p_hover='#005a8b', p_text='#ffffff', p_light='#e3f1fa',
               p_light_hover='#d3e8f6', p_light_text='#00507b', sec='#1b7f8c', fav='#a06c00',
               err='#c2332c', warn='#8c6200', ok='#2b7a3f'),
    dark=dict(p='#5ab4ee', p_hover='#74c1f2', p_text='#06121b', p_light='#12273a',
              p_light_hover='#173146', p_light_text='#a7d4f4', icon='#b6c5d2', sec='#6ccfdb', fav='#e0b44a',
              err='#ef7a72', warn='#e0b44a', ok='#72c389'),
)

# Single source: the theme project defines Wolkenblau too (for Custom CSS + cloud-shell.js);
# its entry wins, the copy above only serves generators that predate it.
THEME = dict(getattr(g, 'THEMES', {}).get('wolkenblau', THEME))
THEME.pop('fonts', None)
bad = g.checks('wolkenblau', THEME)
if bad:
    raise SystemExit(f'contrast check failed: {bad} problems')
css = g.render('wolkenblau', THEME)
css = re.sub(r'^/\*[\s\S]*?\*/\s*', '', css)
css = css.replace('.cs-on', '.nxe-shell')
if re.search(r'url\(\s*["\']?(https?:|//)', css, re.I) or re.search(r'@import', css, re.I):
    raise SystemExit('external resource in template')
head = '''/*
 * NX Enhancer theme template "Wolkenblau" – Nextcloud blue, tuned for NX Enhancer (default)
 * Recommended in Administration → Theming: primary color #00679E, background color #0B6AA8
 * Fonts: system font stack, nothing embedded
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
'''
(ROOT / 'themes/wolkenblau.css').write_text(head + css, encoding='utf-8')

manifest_path = ROOT / 'themes/manifest.json'
manifest = [t for t in json.loads(manifest_path.read_text()) if t['id'] != 'wolkenblau']
manifest.insert(0, dict(id='wolkenblau', name='Wolkenblau', description='Nextcloud blue with a calm sky, tuned for NX Enhancer (default)',
                        primary='#00679E', background='#0B6AA8', file='wolkenblau.css', hash=hashlib.sha256((head + css).encode()).hexdigest()[:12]))
manifest_path.write_text(json.dumps(manifest, indent='\t', ensure_ascii=False) + '\n')
print(f'wolkenblau.css {len(css) / 1024:.0f} KB')
