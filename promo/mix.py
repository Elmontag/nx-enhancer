#!/usr/bin/env python3
"""Mixes ElevenLabs music, voiceover and SFX to the film timeline (seconds of the final video)."""
import subprocess, sys
OFF = 0.3          # voiceover starts at 0.3 s; all cue times below are VO times + OFF
DUR = 37.5
whoosh = [9.55, 13.75, 16.1, 18.25, 20.55, 23.7, 25.25, 26.8, 29.9]
pops = [0.05 + i * .34 for i in range(0, 12, 2)] + [11.32, 12.04, 12.45, 12.96, 15.0, 16.25, 16.98, 18.05, 22.5, 23.0, 23.55, 24.6, 27.2, 28.16, 29.04, 31.48, 32.24, 32.7, 33.25]
inp = ['-i', 'audio/music-full.mp3', '-i', 'audio/voiceover.mp3']
f = []
f.append(f"[0:a]atrim=0:{DUR},asetpts=PTS-STARTPTS,volume=0.55,afade=t=out:st={DUR-2.4}:d=2.4[mus]")
f.append(f"[1:a]adelay={int(OFF*1000)}|{int(OFF*1000)},apad=whole_dur={DUR},volume=1.5,asplit=2[vo][vokey]")
f.append("[mus][vokey]sidechaincompress=threshold=0.03:ratio=5:attack=20:release=350[duck]")
labels = []
for i, t in enumerate(whoosh):
	inp += ['-i', 'audio/sfx-whoosh.mp3']; k = len(inp) // 2 - 1
	d = int((t + OFF - .25) * 1000); f.append(f"[{k}:a]adelay={d}|{d},volume=0.35[w{i}]"); labels.append(f"[w{i}]")
for i, t in enumerate(pops):
	inp += ['-i', 'audio/sfx-pop.mp3']; k = len(inp) // 2 - 1
	d = int((t + OFF) * 1000); f.append(f"[{k}:a]adelay={d}|{d},volume={0.22 if t < 5 else 0.3}[p{i}]"); labels.append(f"[p{i}]")
f.append(f"[duck][vo]{''.join(labels)}amix=inputs={2+len(labels)}:normalize=0:duration=first,atrim=0:{DUR},alimiter=limit=0.95,loudnorm=I=-14:TP=-1:LRA=11[out]")
cmd = ['ffmpeg', '-y', '-v', 'error', *inp, '-filter_complex', ';'.join(f), '-map', '[out]', '-ar', '48000', '-c:a', 'aac', '-b:a', '256k', 'build/audio-mix.m4a']
subprocess.run(cmd, check=True)
print('ok')
