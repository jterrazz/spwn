import { chromium } from 'playwright';
import { builtAt, opened, started } from '../specs/website/window/__setup__/measure.ts';
import * as all from '../specs/website/window/__setup__/states/overlays.ts';
const state = (Object.values(all).flat() as any[]).find((s) => s.id === 'rebuild');
const [, , what = 'alone', secs = '120'] = process.argv;
const origin = 'http://127.0.0.1:4977';
const end = Date.now() + Number(secs) * 1000;
const PLAIN = '* { backdrop-filter: none !important; filter: none !important; box-shadow: none !important; mask: none !important; mix-blend-mode: normal !important; }';
const FLAT = `${PLAIN} * { background-image: none !important; } img, svg, canvas { visibility: hidden !important; }`;
if (what === 'load') {
    const browser = await chromium.launch();
    while (Date.now() < end) { const { page } = await opened(browser, 1440); try { await page.goto(`${origin}/proof.html${state.route}`); await page.locator('main h1').waitFor(); await page.screenshot(); } catch {} await page.context().close(); }
    await browser.close(); process.exit(0);
}
while (Date.now() < end) {
    for (const kind of ['base', 'plain', 'flat', 'warm']) {
        const t = performance.now();
        const browser = await started('wk');
        const launch = Math.round(performance.now() - t);
        try {
            if (kind === 'warm') { const w = (await opened(browser, 1440)).page; const a = performance.now(); await w.setContent('<h1>Ready</h1>'); await w.screenshot(); process.stderr.write(`PROBE-W ${what} blank ${String(Math.round(performance.now() - a))}\n`); await w.context().close(); }
            for (const nth of [1, 2]) {
                const { page } = await opened(browser, 1440);
                if (kind === 'plain' || kind === 'flat') await page.addInitScript((css) => { addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = css; document.head.append(s); }); }, kind === 'plain' ? PLAIN : FLAT);
                process.stderr.write(`PROBE-K ${what} ${kind} launch=${String(launch)} page ${String(nth)}\n`);
                await builtAt(page, origin, state);
                const a = performance.now(); await page.screenshot(); process.stderr.write(`PROBE-S ${what} ${kind} ${String(nth)} shot ${String(Math.round(performance.now() - a))}\n`);
                await page.context().close();
            }
        } catch (error) { process.stderr.write(`PROBE-E ${what} ${kind} ${String(error).slice(0, 200)}\n`); }
        await browser.close();
    }
}
process.exit(0);
