import type { Metric, Series } from '../../../../application/fleet/model.ts';
import { boolOf, listOf, numberOf, textOf } from './asked.ts';

// value: the bars a series is drawn in at most.
const BARS = 60;

const BYTES = 1024 ** 3;

// value: one minute of load as a share of capacity, or memory used in GB. Missing samples stay gaps.
function measureOf(sample: unknown, metric: Metric): number | undefined {
    if (textOf(sample, 'unread') !== undefined) {
        return undefined;
    }
    if (metric === 'cpu') {
        return numberOf(sample, 'busy');
    }
    const used = numberOf(listOf(sample, 'memory'), 'used');
    return used === undefined ? undefined : used / BYTES;
}

// value: every sample of a run of at least three in a row above capacity, from its first to its last.
// invariant: peaks from different buckets cannot establish a run. A missing reading breaks it.
const LASTING = 3;
function sustained(values: readonly (number | undefined)[]) {
    const lasting = values.map(() => false);
    let start = 0;

    // invariant: mark each run once when it ends. The position past the last sample closes a final run.
    for (let at = 0; at <= values.length; at += 1) {
        const value = values[at];
        if (value !== undefined && value > 100) {
            continue;
        }
        if (at - start >= LASTING) {
            lasting.fill(true, start, at);
        }
        start = at + 1;
    }
    return lasting;
}

// value: the share the engine calls an overload from, a full machine when it does not say.
const lineOf = (answer: unknown): number => numberOf(answer, 'limit') ?? 100;

// invariant: whether the present run is an overload is the engine's to say, when it says it.
function lastingOf(answer: unknown, values: readonly (number | undefined)[]) {
    const lasting = sustained(values);
    const overloaded = boolOf(answer, 'overloaded');
    if (overloaded === undefined) {
        return lasting;
    }
    const line = overloaded ? lineOf(answer) : 100;
    const quiet = values.findLastIndex((value) => value === undefined || value <= line);
    return lasting.fill(overloaded, quiet + 1);
}

// value: the word of the engine on a lasting overload, when it serves it, or that none can be said, and the first sample of the present run.
// invariant: a run already there when the history starts has no known beginning, so none is said.
function overloadOf(
    answer: unknown,
    samples: readonly unknown[],
    {
        capacity,
        high,
        raw,
    }: {
        readonly capacity: boolean;
        readonly high: boolean;
        readonly raw: readonly (number | undefined)[];
    },
) {
    const overloaded = boolOf(answer, 'overloaded');
    const known = capacity && raw.length >= LASTING && !raw.slice(-LASTING).includes(undefined);
    const word =
        overloaded === undefined ? (known ? {} : { unjudged: true as const }) : { overloaded };
    if (!(overloaded ?? high)) {
        return word;
    }
    const line = overloaded === true ? lineOf(answer) : 100;
    const before = raw.findLastIndex((value) => value === undefined || value <= line);
    const since = Date.parse(textOf(samples[before + 1], 'at') ?? '');
    return before === -1 || raw.length - 1 - before < LASTING || !Number.isFinite(since)
        ? word
        : { ...word, since };
}

function lastReadOf(samples: readonly unknown[], raw: readonly (number | undefined)[]) {
    const last = raw.findLastIndex((value) => value !== undefined);
    const read = Date.parse(textOf(samples[last], 'at') ?? '');
    const known = raw[last];
    return Number.isFinite(read) && known !== undefined ? { known, read } : {};
}

function bucketed(values: readonly (number | undefined)[], warnings: readonly boolean[]) {
    const count = Math.min(BARS, values.length);
    const bars: number[] = [];
    const gaps: number[] = [];
    const high: number[] = [];
    const first = values.find((value) => value !== undefined);
    if (first === undefined) {
        return { bars };
    }
    for (let i = 0; i < count; i += 1) {
        const start = Math.floor((i * values.length) / count);
        const end = Math.floor(((i + 1) * values.length) / count);
        const bucket = values.slice(start, end).filter((value) => value !== undefined);
        if (!bucket.length) {
            gaps.push(i);
        }
        if (warnings.slice(start, end).some(Boolean)) {
            high.push(i);
        }
        bars.push(bucket.length ? Math.max(...bucket) : (bars.at(-1) ?? first));
    }
    return { bars, ...(gaps.length ? { gaps } : {}), ...(high.length ? { high } : {}) };
}

function coresOf(answer: unknown, samples: readonly unknown[]) {
    const count = numberOf(answer, 'cores') ?? numberOf(samples.at(-1), 'cores');
    return count !== undefined && count > 0 && Number.isSafeInteger(count) ? { cores: count } : {};
}
function volumeOf(answer: unknown, last: unknown) {
    if (last === undefined || textOf(last, 'unread') !== undefined) {
        return {};
    }
    const volume =
        listOf(last, 'disk') ??
        (numberOf(last, 'busy') === undefined ? undefined : listOf(answer, 'disk'));
    const size = numberOf(volume, 'total');
    const used = numberOf(volume, 'used');
    return size !== undefined && size > 0 && used !== undefined && used >= 0 && used <= size
        ? { disk: { total: size / BYTES, free: (size - used) / BYTES } }
        : {};
}
// value: the shortest of the last three waits between samples, so one sleep of the machine is not read as the interval.
function spacingOf(samples: readonly unknown[]) {
    const dates = samples.slice(-4).map((one) => Date.parse(textOf(one, 'at') ?? ''));
    const waits = dates.slice(1).map((at, before) => at - (dates[before] ?? Number.NaN));
    const known = waits.filter((wait) => wait > 0);
    return known.length ? { every: Math.min(...known) } : {};
}

const sizedOf = (sample: unknown): boolean =>
    (numberOf(listOf(sample, 'memory'), 'total') ?? 0) > 0;

// value: the last sample, which a figure is said from: its date, its measure, and what its history says of it.
function sampleOf(
    answer: unknown,
    samples: readonly unknown[],
    {
        capacity,
        high,
        metric,
        raw,
    }: {
        readonly capacity: boolean;
        readonly high: boolean;
        readonly metric: Metric;
        readonly raw: readonly (number | undefined)[];
    },
) {
    const last: unknown = samples.at(-1);
    const time = Date.parse(textOf(last, 'at') ?? '');
    const at = Number.isFinite(time) ? time : undefined;
    const value = metric === 'cpu' || sizedOf(last) ? raw.at(-1) : undefined;
    if (value === undefined) {
        const read = samples.findLast((one) => textOf(one, 'unread') === undefined);
        return { at, value, ...volumeOf(answer, read), ...lastReadOf(samples, raw) };
    }
    return {
        at,
        value,
        ...(high ? { high } : {}),
        ...(metric === 'cpu' ? overloadOf(answer, samples, { capacity, high, raw }) : {}),
    };
}

// invariant: a usage series as activity.show answers it (packages/extensions/machines/activity/contract/activity.ts, `Activity`): one
// invariant: bar per sample of the span, the oldest first, a day of them told in sixty. A sample that could not be read
// invariant: is a gap, named, whose bar holds the measure nearest before it, never a zero. The scale of the processors
// invariant: stays at three times capacity across spans. The memory scale is its total.
export function seriesOf(answer: unknown, metric: Metric): Series | undefined {
    const samples = listOf(answer, 'samples');
    if (!Array.isArray(samples)) {
        return undefined;
    }
    const cores = coresOf(answer, samples);
    const disk = volumeOf(answer, samples.at(-1));
    const raw = samples.map((one: unknown) => measureOf(one, metric));
    const warnings =
        metric === 'cpu' && cores.cores !== undefined
            ? lastingOf(answer, raw)
            : raw.map(() => false);
    const scale = samples
        .map((one: unknown) => numberOf(listOf(one, 'memory'), 'total'))
        .findLast((size) => size !== undefined && size > 0);
    const max = metric === 'cpu' ? 300 : (scale ?? 0) / BYTES;
    const sample = sampleOf(answer, samples, {
        capacity: cores.cores !== undefined,
        high: warnings.at(-1) === true,
        metric,
        raw,
    });
    return {
        ...cores,
        ...disk,
        ...spacingOf(samples),
        ...bucketed(raw, warnings),
        max,
        sample,
    };
}
