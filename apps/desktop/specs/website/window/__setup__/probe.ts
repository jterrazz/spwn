import { readdirSync, readFileSync } from 'node:fs';
import { cpus, loadavg } from 'node:os';
import type { Page } from 'playwright';

type Ticks = Map<string, { name: string; ticks: number }>;
function ticks(threads: boolean): Ticks {
    const out: Ticks = new Map();
    let pids: string[] = [];
    try { pids = readdirSync('/proc').filter((one) => /^\d+$/u.test(one)); } catch { return out; }
    for (const pid of pids) {
        try {
            const tasks = threads ? readdirSync(`/proc/${pid}/task`) : [''];
            for (const task of tasks) {
                const text = readFileSync(threads ? `/proc/${pid}/task/${task}/stat` : `/proc/${pid}/stat`, 'utf8');
                const end = text.lastIndexOf(')');
                const rest = text.slice(end + 2).split(' ');
                out.set(`${pid}/${task}`, { name: text.slice(text.indexOf('(') + 1, end), ticks: Number(rest[11]) + Number(rest[12]) });
            }
        } catch { /* gone */ }
    }
    return out;
}
function spent(before: Ticks, after: Ticks, most = 9): string {
    const sums = new Map<string, number>();
    for (const [id, one] of after) {
        const delta = one.ticks - (before.get(id)?.ticks ?? 0);
        if (delta > 0) { const key = `${one.name}#${id.split('/')[0] ?? ''}`; sums.set(key, (sums.get(key) ?? 0) + delta); }
    }
    return [...sums].sort((a, b) => b[1] - a[1]).slice(0, most).map(([name, n]) => `${name}=${String(n * 10)}ms`).join(' ');
}

const RECORD = `(() => {
  const p = globalThis.__probe = { gaps: [], frames: [], marks: {} };
  let last = performance.now();
  setInterval(() => { const now = performance.now(); if (now - last > 200) p.gaps.push([Math.round(last), Math.round(now - last)]); last = now; }, 20);
  let f = performance.now(), first = true;
  const frame = () => { const now = performance.now(); if (first) { p.marks.frame = Math.round(now); first = false; } if (now - f > 200) p.frames.push([Math.round(f), Math.round(now - f)]); f = now; requestAnimationFrame(frame); };
  requestAnimationFrame(frame);
  document.addEventListener('DOMContentLoaded', () => { p.marks.dom = Math.round(performance.now()); });
  addEventListener('load', () => { p.marks.load = Math.round(performance.now()); });
  document.fonts.ready.then(() => { p.marks.fonts = Math.round(performance.now()); });
})()`;

/** Time each part of a draw and print it with who used the processors. */
export async function probing(page: Page, label: string, acts: readonly (readonly [string, () => Promise<unknown>])[]): Promise<Record<string, number>> {
    await page.addInitScript(RECORD);
    const began = performance.now();
    const before = ticks(false);
    const took: Record<string, number> = {};
    const samples: string[] = [];
    let now = 'none';
    let prior = ticks(true);
    const sampler = setInterval(() => {
        const next = ticks(true);
        if (performance.now() - began > 2500) samples.push(`${((performance.now() - began) / 1000).toFixed(1)}s ${now}: ${spent(prior, next, 7)}`);
        prior = next;
    }, 1000);
    try {
        for (const [name, act] of acts) { now = name; const at = performance.now(); await act(); took[name] = Math.round(performance.now() - at); }
    } finally {
        clearInterval(sampler);
        took.all = Math.round(performance.now() - began);
        let inside = '';
        try {
            inside = await Promise.race([
                page.evaluate(`JSON.stringify({...globalThis.__probe, slow: performance.getEntriesByType('resource').filter((r) => r.duration > 150).map((r) => r.name.split('/').pop() + ':' + Math.round(r.startTime) + '+' + Math.round(r.duration)), paint: performance.getEntriesByType('paint').map((r) => r.name + ':' + Math.round(r.startTime))})`) as Promise<string>,
                new Promise<string>((resolve) => { setTimeout(() => { resolve('no answer in 2 s'); }, 2000); }),
            ]);
        } catch (error) { inside = String(error).slice(0, 80); }
        process.stderr.write(`PROBE ${label} ${JSON.stringify(took)} at=${now} load=${loadavg()[0]?.toFixed(1) ?? ''}/${String(cpus().length)} cpu: ${spent(before, ticks(false))} in: ${inside}\n`);
        for (const one of samples.slice(0, 14)) process.stderr.write(`PROBE-T ${label} ${one}\n`);
    }
    return took;
}
