import { configurationOf, historyOf, pasted, program, remember } from '@spwn/core/extension';
import type { Context, Finding, Machine } from '@spwn/core/extension';

import {
    configuration,
    sample as sampleOf,
    samples,
    spans,
    unknownSpan,
    unreadable,
} from '../../contract/activity.ts';
import type { Activity, Sample, Shown } from '../../contract/activity.ts';
import { due, overloaded as overloadedBy, streak } from '../domain/history.ts';
import type { Meter } from './gateway/meter.ts';
import { activityOf, inside, kept, moment, newest, resting, spanned, written } from './samples.ts';

const secondsOf: Readonly<Record<string, number>> = { '1h': 3600, '24h': 86_400, '6m': 360 };

function taken(at: string, reading: Awaited<ReturnType<Meter['read']>>): Sample {
    const { missing, written: wrote, ...got } = reading;
    return kept({
        ...got,
        at,
        ...(wrote === undefined ? {} : { written: wrote }),
        ...(missing === undefined ? {} : { unread: missing.join('; ') }),
    });
}

// invariant: what was kept is not read again before the next sample is due; a last sample whose moment cannot be read
// holds the job back from nothing.
function waiting(last: Sample | undefined, at: Date, every: number): boolean {
    if (last === undefined) {
        return false;
    }
    try {
        return !due(moment(last.at), Math.floor(at.getTime() / 1000), every);
    } catch {
        return false;
    }
}

export class Work {
    readonly #meter: Meter;
    readonly #sampling = new Map<string, Promise<void>>();

    constructor(meter: Meter) {
        this.#meter = meter;
    }

    // value: the job the core runs at every beat of its clock. It is told the time and never reads it: it reads the
    // machine when a sample is due, and has the core remember it, with why a part of it is not there; a machine that is
    // not read leaves a gap that says why, and the job fails with that reason.
    async sample(context: Context, machine: Machine, at: Date): Promise<void> {
        const name = machine.name();
        const active = this.#sampling.get(name);
        if (active !== undefined) {
            await active;
            return;
        }
        const reading = this.#sample(context, machine, at);
        this.#sampling.set(name, reading);
        try {
            await reading;
        } finally {
            this.#sampling.delete(name);
        }
    }

    async #sample(context: Context, machine: Machine, at: Date): Promise<void> {
        const history = await historyOf(sampleOf, context, machine, {
            chosen: newest(1),
            name: samples,
        });
        if (waiting(history.at(-1), at, configurationOf(configuration, machine).every)) {
            return;
        }
        let failure: Error | undefined;
        let sample: Sample = { at: written(at) };
        try {
            sample = taken(sample.at, await this.#meter.read(context, machine));
        } catch (error) {
            failure = error instanceof Error ? error : new Error(String(error));
            sample = { at: sample.at, unread: unreadable.because(machine.name(), failure).said() };
        }
        await remember(context, machine, samples, sample);
        if (failure !== undefined) {
            throw failure;
        }
    }
}

// invariant: the one verdict of a machine at work: the page, the call and the need read it here, so none of them uses
// another limit or another word.
function judged(
    machine: Machine,
    history: readonly Sample[],
): { readonly limit: number; readonly overloaded?: boolean } {
    const limit = configurationOf(configuration, machine).overloaded;
    const verdict = overloadedBy(
        history.map((each) => each.busy),
        limit,
    );
    return { ...(verdict === undefined ? {} : { overloaded: verdict }), limit };
}

// value: what was kept of the machine over the span, never a reading of it now: a page is drawn without waiting on a
// far machine. One that is stopped is said so, and nothing it kept is said of now.
export async function read(context: Context, machine: Machine, shown: Shown): Promise<Activity> {
    const span = shown.span === null || shown.span === '' ? (spans[0] ?? '') : shown.span;
    if (!spans.includes(span)) {
        throw unknownSpan.because(span, new Error(`the spans are [${spans.join(' ')}]`));
    }
    const stopped = (await machine.stopped?.(context)) === true;
    try {
        const seconds = secondsOf[span] ?? 0;
        const history = await historyOf(sampleOf, context, machine, {
            chosen: spanned(seconds),
            name: samples,
        });
        const within = inside(history, seconds);
        const { limit, ...verdict } = judged(machine, history);
        return stopped
            ? { ...activityOf(machine.name(), span, resting(within)), limit }
            : { ...activityOf(machine.name(), span, within), ...verdict, limit };
    } catch (error) {
        throw unreadable.because(machine.name(), error);
    }
}

export async function overloaded(context: Context, machine: Machine): Promise<readonly Finding[]> {
    let history: readonly Sample[];
    try {
        history = await historyOf(sampleOf, context, machine, {
            chosen: newest(streak),
            name: samples,
        });
    } catch {
        return [
            {
                says: `the samples of ${machine.name()} could not be read`,
                repair: `run \`${program} activity show --on ${pasted(machine.name())}\``,
            },
        ];
    }
    const { limit, overloaded: over } = judged(machine, history);
    if (over !== true) {
        return [];
    }
    return [
        {
            says: `${machine.name()} is overloaded: its last ${String(streak)} samples keep more than ${String(limit)}% of its processors busy`,
            repair: `run \`${program} activity show --on ${pasted(machine.name())}\`, then stop what works too hard on it`,
        },
    ];
}

// value: every processor busy. A load counts what waits too, so its share goes past this.
const full = 100;

function times(share: number): string {
    return `${String(Math.round(share / 10) / 10)} times`;
}

// value: the one line the menu bar says of a machine at work, over the span a page opens on: a flat line, whose peak
// is its mean, names no peak, and work past what the processors can do is said so, never as a share of them.
export async function brief(context: Context, machine: Machine): Promise<string> {
    const shown = await read(context, machine, { span: null });
    if (shown.stopped === true) {
        return 'stopped';
    }
    const last = shown.samples.at(-1);
    if (last === undefined) {
        return 'not sampled yet';
    }
    const { mean, now, peak } = shown;
    if (last.busy === undefined || now === undefined || peak === undefined) {
        return `not read: ${last.unread ?? ''}`;
    }
    if (now > full) {
        return `fully busy, with ${times(now)} the work its processors can do`;
    }
    if (peak === mean) {
        return `${String(now)}% busy`;
    }
    const most = peak > full ? 'fully busy' : `${String(peak)}%`;
    return `${String(now)}% busy, ${most} at its peak`;
}
