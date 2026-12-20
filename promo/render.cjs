// Renders film.html frame by frame (deterministic timeline) and pipes JPEG frames into ffmpeg.
// Usage: node render.cjs [fps] [out.mp4] [9x16|4x5|1x1]
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const fps = +(process.argv[2] || 30), out = process.argv[3] || 'build/video-only.mp4', fmt = process.argv[4] || '9x16';
const SIZES = { '9x16': [1080, 1920], '4x5': [1080, 1350], '1x1': [1080, 1080] };
(async () => {
	const b = await chromium.launch();
	const p = await b.newPage({ viewport: { width: SIZES[fmt][0], height: SIZES[fmt][1] }, deviceScaleFactor: 1 });
	await p.goto('file://' + path.resolve(__dirname, 'film.html') + '?fmt=' + fmt);
	await p.evaluate(() => document.fonts.ready);
	await p.waitForLoadState('networkidle');
	const dur = await p.evaluate(() => window.DURATION);
	const n = Math.round(dur * fps);
	const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
		'-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
	for (let i = 0; i < n; i++) {
		await p.evaluate(t => renderFrame(t), i / fps);
		const buf = await p.screenshot({ type: 'jpeg', quality: 93 });
		if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
		if (i % 150 === 0) console.log(`frame ${i}/${n}`);
	}
	ff.stdin.end();
	await new Promise(r => ff.on('close', r));
	await b.close();
	console.log('done', out);
})();
