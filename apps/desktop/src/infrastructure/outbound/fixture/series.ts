import type { Metric, Series } from '../../../application/fleet/model.ts';

// value: the bars of every series, one per minute of its span.
const BARS = 60;

const WORD = 4_294_967_296;

// value: a whole number as an unsigned 32-bit word, as the engine of a page reads one for its bit operators.
const word = (value: number): number => ((value % WORD) + WORD) % WORD;

// value: the bits of two words combined one by one, `either` for an or, `one` for an exclusive or; the demo's seeded
// value: random is written with bit operators, and this repeats them in arithmetic.
function bitwise(a: number, b: number, keep: 'either' | 'one'): number {
    let [left, right, result, bit] = [word(a), word(b), 0, 1];
    for (let i = 0; i < 32; i += 1) {
        const [x, y] = [left % 2, right % 2];
        if (keep === 'one' ? x !== y : x + y > 0) {
            result += bit;
        }
        left = Math.floor(left / 2);
        right = Math.floor(right / 2);
        bit *= 2;
    }
    return result;
}

const shifted = (value: number, by: number): number => Math.floor(word(value) / 2 ** by);

// value: the demo's seeded random (mulberry32), so each series is the demo's bar for bar.
function seeded(seed: number): () => number {
    let a = seed;
    return () => {
        a = word(a + 0x6d_2b_79_f5);
        let t = Math.imul(bitwise(a, shifted(a, 15), 'one'), bitwise(a, 1, 'either'));
        const mixed = Math.imul(bitwise(t, shifted(t, 7), 'one'), bitwise(t, 61, 'either'));
        t = bitwise(t + mixed, t, 'one');
        return bitwise(t, shifted(t, 14), 'one') / WORD;
    };
}

// value: the number the series of a machine is seeded with, by its name, for the four whose recorded figures the window's
// value: references hold: found by counting up from one until the value now, the peak and their shares, rounded, are
// value: the recorded ones.
const SEEDS: ReadonlyMap<string, number> = new Map([
    ['domekitchen-linux', 467_489],
    ['domekitchen-macos', 65_891],
    ['tmp-bench9', 562_337],
    ['tmp-desktop7-build', 9368],
]);

// value: the demo's string hash (FNV-1a), the seed of a series, from its start or from where it stands.
function hashed(text: string, from = 2_166_136_261): number {
    let h = from;
    for (const c of text) {
        h = Math.imul(bitwise(h, c.codePointAt(0) ?? 0, 'one'), 16_777_619);
    }
    return word(h);
}

// value: a series as the demo seeds it (data.js `series`), by the machine and its key: `cpu`, or `mem` for memory.
export function seriesOf(
    id: string,
    metric: Metric,
    { base, max, at }: { readonly base: number; readonly max: number; readonly at: number },
): Series {
    const random = seeded(
        hashed(`:${metric === 'cpu' ? 'cpu' : 'mem'}`, SEEDS.get(id) ?? hashed(id)),
    );
    const bars: number[] = [];
    let value = base;
    for (let i = 0; i < BARS; i += 1) {
        value += (random() - 0.5) * base * 0.35 + (base - value) * 0.2;
        if (random() > 0.94) {
            value += base * 0.9 * random();
        }
        bars.push(Math.max(max * 0.01, Math.min(max, value)));
    }
    return { bars, max, sample: { at, value: bars.at(-1) } };
}
