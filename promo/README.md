<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
# Imagefilm (Social Media, 9:16)

`NX-Enhancer-Imagefilm-9x16.mp4` – 37,5 s, 1080×1920, 30 fps, H.264 + AAC (−14 LUFS), für Reels, TikTok,
Shorts und Status. Untertitel sind eingebrannt, damit der Film auch ohne Ton funktioniert.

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
| 30–37,5 s | CTA: kostenlos, Open Source, „Jetzt holen“, GitHub-Adresse | Zoom-Blur-Übergang, Shine-Sweep, Puls im Takt |

## Ton (ElevenLabs, sparsam: je eine Generierung)

- `audio/music-full.mp3` – Musik (Music v2.5, instrumental); der Drop bei 6,1 s trifft das Logo-Reveal.
- `audio/voiceover.mp3` – Sprecherin „Lina – Frisch & Sympathisch“ (Eleven v4, deutsch). Die Wortzeiten
  stehen in `words.js` und steuern Schnitte und Untertitel.
- `audio/sfx-whoosh.mp3`, `audio/sfx-pop.mp3` – Sound-Effekte (Sound Effects v3) für Übergänge und Klicks.

## Neu erzeugen

```sh
cd promo
python3 mix.py                         # build/audio-mix.m4a (Ducking der Musik unter der Stimme)
node render.cjs 30 build/video-only.mp4  # rendert film.html Frame für Frame (Playwright + ffmpeg)
ffmpeg -i build/video-only.mp4 -i build/audio-mix.m4a -c copy -map 0:v -map 1:a NX-Enhancer-Imagefilm-9x16.mp4
```

`film.html` im Browser öffnen spielt den Film live ab (ohne Ton); `film.html?t=12.5` zeigt ein Standbild.
Zeiten im Code sind Sprecher-Zeiten; der Sprecher beginnt bei 0,3 s.
