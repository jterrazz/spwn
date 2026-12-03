import type { Activity, Rate, Sample } from '../../contract/activity.ts';
import { rate, summary, within } from '../domain/history.ts';

const instant = /^\d{4}-\d{2}-\d{2}[Tt]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:[Zz]|[+-]\d{2}:\d{2})$/u;

// value: a moment kept in a sample, in whole seconds, as RFC 3339 writes it.
export function moment(at: string): number {
    const parsed = instant.test(at) ? Date.parse(at) : Number.NaN;
    if (Number.isNaN(parsed)) {
        throw new TypeError(
            `parsing time ${JSON.stringify(at)} as "2006-01-02T15:04:05Z07:00": cannot parse it`,
        );
    }
    return Math.floor(parsed / 1000);
}

// value: a moment written as RFC 3339 writes it, in whole seconds, in UTC.
export function written(at: Date): string {
    return at.toISOString().replace(/\.\d{3}Z$/u, 'Z');
}

// invariant: a sample is written as its contract says it, its fields in the order the contract holds them, and what
// was not read left out.
export function kept(held: Sample): Sample {
    const { at, busy, disk, memory, received, system, unread, written: wrote } = held;
    return {
        at,
        ...(system === undefined ? {} : { system }),
        ...(busy === undefined ? {} : { busy }),
        ...(memory === undefined ? {} : { memory: { used: memory.used, total: memory.total } }),
        ...(disk === undefined ? {} : { disk: { used: disk.used, total: disk.total } }),
        ...(wrote === undefined ? {} : { written: wrote }),
        ...(received === undefined ? {} : { received }),
        ...(unread === undefined ? {} : { unread }),
    };
}

// invariant: a rate is taken between two samples kept in a row, each having read both counts; a gap between them, or
// a count that went back, gives none.
function rated(before: Sample | undefined, after: Sample, between: number): Rate | undefined {
    if (
        before?.written === undefined ||
        before.received === undefined ||
        after.written === undefined ||
        after.received === undefined
    ) {
        return undefined;
    }
    const wrote = rate(before.written, after.written, between);
    const came = rate(before.received, after.received, between);
    return wrote === undefined || came === undefined
        ? undefined
        : { at: after.at, written: wrote, received: came };
}

type Figures = Pick<Activity, 'disk' | 'memory' | 'now' | 'received' | 'system' | 'written'>;

function figuresOf(held: Sample): Figures {
    return {
        ...(held.system === undefined ? {} : { system: held.system }),
        ...(held.busy === undefined ? {} : { now: held.busy }),
        ...(held.memory === undefined ? {} : { memory: held.memory }),
        ...(held.disk === undefined ? {} : { disk: held.disk }),
    };
}

// value: what a reading holds of the samples kept, within a span counted back from the newest: the samples, the
// rates between two in a row, how busy each read one was, and the figures of the last read.
export type Inside = {
    readonly busy: readonly number[];
    readonly figures: Figures;
    readonly rates: readonly Rate[];
    readonly samples: readonly Sample[];
};

// invariant: the figures are those of the last sample read in the span, and what it wrote and received those of the
// rate that ends at the last sample, when the sample before it was read too.
export function inside(history: readonly Sample[], span: number): Inside {
    const newest = history.at(-1);
    const latest = newest === undefined ? 0 : moment(newest.at);
    const samples: Sample[] = [];
    const rates: Rate[] = [];
    const busy: number[] = [];
    let figures: Figures = {};
    let before: Sample | undefined;
    let then = 0;
    for (const each of history.map(kept)) {
        const at = moment(each.at);
        if (!within(at, latest, span)) {
            continue;
        }
        samples.push(each);
        if (each.busy !== undefined) {
            busy.push(each.busy);
            figures = figuresOf(each);
        }
        const moved = rated(before, each, at - then);
        if (moved !== undefined) {
            rates.push(moved);
            figures = { ...figures, received: moved.received, written: moved.written };
        }
        before = each;
        then = at;
    }
    return { busy, figures, rates, samples };
}

// invariant: a reading is its figures, its peak and mean when a sample was read, then its samples and its rates.
export function activityOf(machine: string, span: string, taken: Inside): Activity {
    const summed = summary(taken.busy);
    const { disk, memory, now, received, system, written: wrote } = taken.figures;
    return {
        machine,
        span,
        ...(system === undefined ? {} : { system }),
        ...(now === undefined ? {} : { now }),
        ...(summed === undefined ? {} : { peak: summed.peak, mean: summed.mean }),
        ...(memory === undefined ? {} : { memory }),
        ...(disk === undefined ? {} : { disk }),
        ...(wrote === undefined ? {} : { written: wrote }),
        ...(received === undefined ? {} : { received }),
        samples: taken.samples,
        rates: taken.rates,
    };
}
