import type { Metric, Series } from '../../../application/fleet/model.ts';

// value: the bars of every series, one per minute of its span.
const BARS = 60;

// value: the demo's seeded random (mulberry32), so each series is the demo's bar for bar.
function seeded(seed: number): () => number {
    let a = seed;
    return () => {
        a = (Math.trunc(a) + 0x6d_2b_79_f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
    };
}

// value: the demo's string hash (FNV-1a), the seed of a series.
function hashed(text: string): number {
    let h = 2_166_136_261;
    for (const c of text) {
        h = Math.imul(h ^ (c.codePointAt(0) ?? 0), 16_777_619);
    }
    return h >>> 0;
}

// value: a series as the demo seeds it (data.js `series`), by the machine and its key: `cpu`, or `mem` for memory.
export function seriesOf(id: string, metric: Metric, base: number, max: number): Series {
    const random = seeded(hashed(`${id}:${metric === 'cpu' ? 'cpu' : 'mem'}`));
    const bars: number[] = [];
    let value = base;
    for (let i = 0; i < BARS; i += 1) {
        value += (random() - 0.5) * base * 0.35 + (base - value) * 0.2;
        if (random() > 0.94) {
            value += base * 0.9 * random();
        }
        bars.push(Math.max(max * 0.01, Math.min(max, value)));
    }
    return { bars, max };
}
