// Renders the thumbnail (cover scene of film.html) in all three formats.
// Usage: node cover.cjs [outdir]
const { chromium } = require('playwright');
const path = require('path');
const sizes = { '9x16': [1080, 1920], '4x5': [1080, 1350], '1x1': [1080, 1080] };
(async () => {
	const b = await chromium.launch();
	const out = process.argv[2] || __dirname;
	for (const [f, [w, h]] of Object.entries(sizes)) {
		const p = await b.newPage({ viewport: { width: w, height: h } });
		const errs = []; p.on('pageerror', e => errs.push(e.message));
		await p.goto('file://' + path.resolve(__dirname, 'film.html') + '?fmt=' + f);
		await p.evaluate(() => document.fonts.ready);
		await p.waitForLoadState('networkidle');
		await p.evaluate(() => renderCover());
		await p.screenshot({ path: path.join(out, `NX-Enhancer-Vorschaubild-${f}.png`) });
		console.log(f, errs.join('; ') || 'ok');
		await p.close();
	}
	await b.close();
})();
