import { rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { webkit } from 'playwright';
import { builtAt, opened, started } from '../specs/website/window/__setup__/measure.ts';
import * as all from '../specs/website/window/__setup__/states/overlays.ts';
const state = (Object.values(all).flat() as any[]).find((s) => s.id === 'rebuild');
const origin = 'http://127.0.0.1:4977';
const what = process.argv[2];
const home = process.env.HOME ?? '';
const say = (text: string) => process.stderr.write(`PROBE-C ${what} ${text}\n`);
const caches = () => { try { say(`caches ${execFileSync('sh', ['-c', `du -sk ${home}/.cache/* 2>/dev/null | tr '\\n' ' '`]).toString()}`); } catch {} };
async function base(name: string, css = '') {
    const browser = await started('wk');
    for (const nth of [1, 2]) {
        const { page } = await opened(browser, 1440);
        page.setDefaultTimeout(60_000);
        if (css !== '') await page.addInitScript((text) => { addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = text; document.head.append(s); }); }, css);
        const a = performance.now();
        await builtAt(page, origin, state);
        say(`${name} page ${nth} ${Math.round(performance.now() - a)}`);
    }
    await browser.close(); caches();
}
async function synthetic(name: string, style: string) {
    const browser = await webkit.launch();
    const { page } = await opened(browser, 1440);
    const a = performance.now();
    await page.setContent(`<body style="background:linear-gradient(red,blue)"><h1>Ready</h1><div style="position:fixed;inset:40px;background:#0004;${style}">over</div>`);
    await page.screenshot({ timeout: 60_000 });
    say(`synthetic ${name} ${Math.round(performance.now() - a)}`);
    await browser.close(); caches();
}
if (what === 'cause') {
    await base('cold'); await base('kept');
    for (const one of ['mesa_shader_cache', 'mesa_shader_cache_db', 'mesa_shader_cache_sf']) rmSync(`${home}/.cache/${one}`, { force: true, recursive: true });
    await base('mesa-removed'); await base('kept-again');
    process.env.MESA_SHADER_CACHE_DISABLE = 'true'; await base('mesa-off'); await base('mesa-off-again');
}
if (what === 'synthetic') { await synthetic('none', ''); await synthetic('shadow', 'box-shadow:0 10px 30px #000;border-radius:12px'); await synthetic('blur', 'backdrop-filter:blur(16px)'); await synthetic('blur-again', 'backdrop-filter:blur(16px)'); await synthetic('blur-radius', 'backdrop-filter:blur(16px);border-radius:12px'); await synthetic('saturate', 'backdrop-filter:blur(10px) saturate(.75)'); await base('after'); }
if (what === 'nobackdrop') { await base('no-backdrop', '* { backdrop-filter: none !important; }'); await base('after'); }
if (what === 'noshadow') { await base('no-shadow', '* { box-shadow: none !important; }'); await base('after'); }
if (what === 'sweep') {
    const { createViteServer } = await import('vitest/node');
    const server = await createViteServer({ appType: 'custom', configFile: false, logLevel: 'silent', server: { middlewareMode: true } });
    const { fileURLToPath } = await import('node:url');
    const states = ((await server.ssrLoadModule(fileURLToPath(new URL('../specs/website/window/__setup__/states.ts', import.meta.url)))) as any).STATES as any[];
    const browser = await started('wk'); const took: [number, string][] = []; const end = Date.now() + 480_000;
    for (const one of states) for (const width of one.widths) {
        if (Date.now() > end) break;
        const { page } = await opened(browser, width); const a = performance.now();
        try { await builtAt(page, origin, one); took.push([Math.round(performance.now() - a), `${one.lot}/${one.id}/${width}`]); } catch (error) { say(`error ${one.id} ${String(error).slice(0, 120)}`); }
        await page.context().close();
    }
    await server.close(); await browser.close();
    say(`states ${states.length} drawn ${took.length}`);
    for (const [ms, name] of took.toSorted((a, b) => b[0] - a[0]).slice(0, 20)) say(`slow ${name} ${ms}`);
}
process.exit(0);
