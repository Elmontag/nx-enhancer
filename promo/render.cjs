// Renders film.html frame by frame (deterministic timeline) and pipes JPEG frames into ffmpeg.
// Usage: node render.js [fps] [out.mp4]
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const fps = +(process.argv[2] || 30), out = process.argv[3] || 'build/video-only.mp4';
(async () => {
	const b = await chromium.launch();
	const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
	await p.goto('file://' + path.resolve(__dirname, 'film.html'));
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
