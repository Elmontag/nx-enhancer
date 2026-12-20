<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
# Imagefilm (Social Media, 9:16)

| Datei | Format | Für |
| --- | --- | --- |
| `NX-Enhancer-Imagefilm-9x16.mp4` | 1080×1920 | Reels, TikTok, Shorts, Status |
| `NX-Enhancer-Imagefilm-4x5.mp4` | 1080×1350 | Feed (Instagram, Facebook, LinkedIn) |
| `NX-Enhancer-Imagefilm-1x1.mp4` | 1080×1080 | Feed, Mastodon, X |
| `NX-Enhancer-Vorschaubild-*.png` | je Format | Titelbild / Thumbnail |

Alle Filme: 37,5 s, 30 fps, H.264 + AAC (−14 LUFS), Untertitel eingebrannt (funktioniert ohne Ton).
4:5 und 1:1 behalten die 1080 px breite Spalte, schneiden unten ab 1700 px ab, skalieren auf die
Zielhöhe und lassen die Hintergründe seitlich auslaufen.

## Alt-Text

> Animierter Werbefilm für NX Enhancer, eine kostenlose Open-Source-App für Nextcloud. Zuerst stapeln
> sich zehn App-Fenster mit roten Benachrichtigungen, bis sie auseinanderfliegen, dann erscheint das
> Logo. Gezeigt werden eine Startseite mit Tagesübersicht, Aufgaben und Terminen, eine App-Leiste und
> die Befehlspalette: Strg+K macht aus „Zahnarzt morgen 10 Uhr“ einen Termin. Ein Musikplayer läuft beim
> App-Wechsel weiter. Außerdem: Vorgaben für Gruppen, eine Ankündigung „Sommerfest am Samstag“ und sechs
> Farbdesigns. Drei Handys zeigen die App für Verein, Familie und Büro. Am Ende: „Jetzt holen – im
> Nextcloud App Store“ und apps.nextcloud.com/apps/nxenhancer. Mit Sprecherin, Musik und Untertiteln.

Kurz: Animierter Werbefilm: NX Enhancer bringt Ordnung in Nextcloud – Startseite, App-Leiste, Strg+K,
Musikplayer, Gruppenvorgaben und Designs, für Verein, Familie und Büro. Kostenlos und Open Source.

Vorschaubild: Logo und Schriftzug NX Enhancer über der Zeile „Deine Nextcloud. Aufgeräumt.“, darunter
die Startseite der App schräg im Rahmen, eine Taste „Strg + K“ und der Hinweis „Musik läuft weiter“;
unten „Verein“, „Familie“, „Büro“ und „Kostenlos im Nextcloud App Store“.

## Die zwei USPs

1. **Alles auf einen Blick** – Startseite mit Tag, Aufgaben und Terminen, App-Leiste mit einem Klick,
   Strg+K für alles, Musik läuft beim App-Wechsel weiter.
2. **Passt sich euch an** – Vorgaben für Gruppen (mit Sperre), Ankündigungen für alle, sechs Designs.

Beide tragen für Vereine (Vorstand, Training, Sommerfest), Familien (Elternabend, Playlist, Oma) und
Büros (Stand-up, Rechnung, Kundentermin); Szene 5 zeigt die drei Zielgruppen nebeneinander.

## Ablauf

| Zeit | Szene | Technik |
| --- | --- | --- |
| 0–6 s | Hook: zehn Apps, Badges, Chaos, „Weg.“ mit Glitch | Feder-Physik, Noise-Jitter, RGB-Split, Explosion mit Bewegungsunschärfe |
| 6–10 s | Logo-Reveal auf dem Musik-Drop | Kreis-Maske, SVG-Line-Drawing, Partikel, Kinetic Type |
| 10–14 s | USP 1: Dashboard, Kamera fährt auf Heute → Aufgaben → Termine | 3D-Perspektive, Kamerafahrt im Screenshot, Highlight, Häkchen |
| 14–17 s | App-Leiste: Klick auf Dateien | Shared-Element-Indikator, Ripple, Clip-Wipe |
| 17–19 s | Strg+K, Schnellaktion „Zahnarzt morgen 10 Uhr“ | 3D-Tasten, Tipp-Animation, gestaffelte Ergebnisse, Toast |
| 19–21 s | Mini-Player bleibt, Apps wechseln | Whip-Pans mit Unschärfe, Equalizer, Fortschrittsring |
| 21–24 s | USP 2: Vorgaben für Gruppen | Kamera-Zoom in die Administration, 3D-Menü, Sperr-Icons |
| 24–26 s | Ankündigung schiebt Inhalt nach unten | Diagonal-Wipe, Layout-Push |
| 26–27 s | Sechs Designs im Takt | Kreis-Reveals, Theme-Farben aus `themes/manifest.json` |
| 27–30 s | Verein · Familie · Büro | 3D-Fächer, Fokus-Spring, wortgenau zum Sprecher |
| 30–37,5 s | CTA: kostenlos, Open Source, „Jetzt holen – im Nextcloud App Store“, apps.nextcloud.com/apps/nxenhancer | Zoom-Blur-Übergang, Shine-Sweep, Puls im Takt |

## Ton (ElevenLabs, sparsam: je eine Generierung)

- `audio/music-full.mp3` – Musik (Music v2.5, instrumental); der Drop bei 6,1 s trifft das Logo-Reveal.
- `audio/voiceover.mp3` – Sprecherin „Lina – Frisch & Sympathisch“ (Eleven v4, deutsch). Die Wortzeiten
  stehen in `words.js` und steuern Schnitte und Untertitel.
- `audio/sfx-whoosh.mp3`, `audio/sfx-pop.mp3` – Sound-Effekte (Sound Effects v3) für Übergänge und Klicks.

## Neu erzeugen

```sh
cd promo
python3 mix.py                         # build/audio-mix.m4a (Ducking der Musik unter der Stimme)
for f in 9x16 4x5 1x1; do               # rendert film.html Frame für Frame (Playwright + ffmpeg)
  node render.cjs 30 build/video-$f.mp4 $f
  ffmpeg -i build/video-$f.mp4 -i build/audio-mix.m4a -c copy -map 0:v -map 1:a NX-Enhancer-Imagefilm-$f.mp4
done
node cover.cjs                         # Vorschaubilder
```

`film.html` im Browser öffnen spielt den Film live ab (ohne Ton); `film.html?t=12.5` zeigt ein Standbild, `?fmt=4x5` bzw. `?fmt=1x1` das Format, `?cover` das Vorschaubild.
Zeiten im Code sind Sprecher-Zeiten; der Sprecher beginnt bei 0,3 s.
