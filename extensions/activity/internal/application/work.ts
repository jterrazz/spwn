import { configurationOf, historyOf, remember } from '@spwn/core/extension';
import type { Context, Finding, Machine } from '@spwn/core/extension';

import {
    configuration,
    sample as sampleOf,
    samples,
    spans,
    unknownSpan,
    unreadable,
} from '../../contract/activity.ts';
import type { Activity, Rate, Sample, Shown } from '../../contract/activity.ts';
import * as domain from '../domain/work.ts';
import type { Meter } from './gateway/meter.ts';

const seconds: Readonly<Record<string, number>> = { '24h': 86_400, '1h': 3600, '6m': 360 };

const instant = /^\d{4}-\d{2}-\d{2}[Tt]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:[Zz]|[+-]\d{2}:\d{2})$/u;

// value: a moment kept in a sample, in whole seconds, as RFC 3339 writes it.
function moment(at: string): number {
    const parsed = instant.test(at) ? Date.parse(at) : Number.NaN;
    if (Number.isNaN(parsed)) {
        throw new Error(`parsing time ${JSON.stringify(at)} as "2006-01-02T15:04:05Z07:00": cannot parse it`);
    }
    return Math.floor(parsed / 1000);
}

function written(at: Date): string {
    return at.toISOString().replace(/\.\d{3}Z$/u, 'Z');
}

// invariant: a sample is written as its contract says it, its fields in the order the contract holds them, and what
// was not read left out.
function kept(held: Sample): Sample {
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
    const wrote = domain.rate(before.written, after.written, between);
    const came = domain.rate(before.received, after.received, between);
    return wrote === undefined || came === undefined
        ? undefined
        : { at: after.at, written: wrote, received: came };
}

export class Work {
    readonly #meter: Meter;

    constructor(meter: Meter) {
        this.#meter = meter;
    }

    // value: the job the core runs at every beat of its clock. It is told the time and never reads it: it reads the
    // machine when a sample is due, and has the core remember it; a machine that is not read leaves a gap that says
    // why, and the job fails with that reason.
    readonly sample = async (context: Context, machine: Machine, at: Date): Promise<void> => {
        const history = await historyOf(sampleOf, context, machine, samples);
        const last = history.at(-1);
        if (last !== undefined) {
            let before: number | undefined;
            try {
                before = moment(last.at);
            } catch {
                before = undefined;
            }
            if (
                before !== undefined &&
                !domain.due(before, Math.floor(at.getTime() / 1000), configurationOf(configuration, machine).every)
            ) {
                return;
            }
        }
        let taken: Sample = { at: written(at) };
        let failure: unknown;
        try {
            const reading = await this.#meter.read(context, machine);
            taken = {
                at: taken.at,
                system: reading.system,
                busy: reading.busy,
                memory: reading.memory,
                disk: reading.disk,
                written: reading.written,
                received: reading.received,
            };
        } catch (error) {
            failure = error;
            taken = { at: taken.at, unread: unreadable.because(machine.name(), error).said() };
        }
        await remember(context, machine, samples, kept(taken));
        if (failure !== undefined) {
            throw failure;
        }
    };

    // value: what was kept of the machine over the span, never a reading of it now: a page is drawn without waiting on
    // a far machine.
    readonly read = async (context: Context, machine: Machine, shown: Shown): Promise<Activity> => {
        const span = shown.span === null || shown.span === '' ? (spans[0] ?? '') : shown.span;
        if (!spans.includes(span)) {
            throw unknownSpan.because(span, new Error(`the spans are [${spans.join(' ')}]`));
        }
        const long = seconds[span] ?? 0;
        try {
            return await this.#over(context, machine, span, long);
        } catch (error) {
            throw unreadable.because(machine.name(), error);
        }
    };

    async #over(context: Context, machine: Machine, span: string, long: number): Promise<Activity> {
        const history = await historyOf(sampleOf, context, machine, samples);
        const newest = history.at(-1);
        if (newest === undefined) {
            return { machine: machine.name(), span, samples: [], rates: [] };
        }
        const latest = moment(newest.at);
        const within: Sample[] = [];
        const rates: Rate[] = [];
        const busy: number[] = [];
        let before: Sample | undefined;
        let then = 0;
        let figures: Pick<Activity, 'disk' | 'memory' | 'now' | 'system'> = {};
        let moved: Pick<Activity, 'received' | 'written'> = {};
        for (const each of history) {
            const held = kept(each);
            const at = moment(held.at);
            if (!domain.within(at, latest, long)) {
                continue;
            }
            within.push(held);
            if (held.busy !== undefined) {
                busy.push(held.busy);
                figures = {
                    ...(held.system === undefined ? {} : { system: held.system }),
                    now: held.busy,
                    ...(held.memory === undefined ? {} : { memory: held.memory }),
                    ...(held.disk === undefined ? {} : { disk: held.disk }),
                };
                moved = {};
            }
            const rate = rated(before, held, at - then);
            if (rate !== undefined) {
                rates.push(rate);
                moved = { written: rate.written, received: rate.received };
            }
            before = held;
            then = at;
        }
        const summed = domain.summary(busy);
        return {
            machine: machine.name(),
            span,
            ...(figures.system === undefined ? {} : { system: figures.system }),
            ...(figures.now === undefined ? {} : { now: figures.now }),
            ...(summed === undefined ? {} : { peak: summed.peak, mean: summed.mean }),
            ...(figures.memory === undefined ? {} : { memory: figures.memory }),
            ...(figures.disk === undefined ? {} : { disk: figures.disk }),
            ...moved,
            samples: within,
            rates,
        };
    }

    readonly overloaded = async (context: Context, machine: Machine): Promise<readonly Finding[]> => {
        const limit = configurationOf(configuration, machine).overloaded;
        let history: readonly Sample[];
        try {
            history = await historyOf(sampleOf, context, machine, samples);
        } catch {
            return [
                {
                    says: `the samples of ${machine.name()} could not be read`,
                    repair: `run \`activity show ${machine.name()}\``,
                },
            ];
        }
        if (domain.overloaded(history.map((each) => each.busy), limit)) {
            return [
                {
                    says: `${machine.name()} is overloaded: its last ${String(domain.streak)} samples keep more than ${String(limit)}% of its processors busy`,
                    repair: `run \`activity show ${machine.name()}\`, then stop what works too hard on it`,
                },
            ];
        }
        return [];
    };

    // value: the one line the menu bar says of a machine at work, over the span a page opens on: a flat line, whose
    // peak is its mean, names no peak.
    readonly brief = async (context: Context, machine: Machine): Promise<string> => {
        const read = await this.read(context, machine, { span: null });
        const last = read.samples.at(-1);
        if (last === undefined) {
            return 'not sampled yet';
        }
        if (last.busy === undefined) {
            return `not read: ${last.unread ?? ''}`;
        }
        return read.peak === read.mean
            ? `${String(read.now)}% busy`
            : `${String(read.now)}% busy, ${String(read.peak)}% at its peak`;
    };
}
