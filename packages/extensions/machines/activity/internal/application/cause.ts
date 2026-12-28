import { configurationOf, historyOf } from '@spwn/core/extension';
import type { Context, Machine } from '@spwn/core/extension';

import { configuration, sample, samples, unreadable } from '../../contract/activity.ts';
import type { Cause, Sample } from '../../contract/activity.ts';
import { overloaded, streak } from '../domain/history.ts';
import { explaining } from '../domain/programs.ts';
import type { Weigher } from './gateway/meter.ts';
import { newest } from './samples.ts';

// value: the cause of the overload of each machine, read when it is asked and kept until the next sample.
export class Causes {
    readonly #kept = new Map<string, { readonly answer: Promise<Cause>; readonly at: string }>();
    readonly #weigher: Weigher;

    constructor(weigher: Weigher) {
        this.#weigher = weigher;
    }

    // invariant: a machine that is stopped has no overload to explain, whatever its last samples said, and is not read.
    // invariant: a machine is read only when its last samples say it is overloaded, and once per sample, however many
    // ask; a reading cut by the end of its call is no answer to the next.
    async read(context: Context, machine: Machine): Promise<Cause> {
        const name = machine.name();
        if ((await machine.stopped?.(context)) === true) {
            this.#kept.delete(name);
            return {
                machine: name,
                cause: 'not-known',
                why: 'it is stopped, so nothing runs on it',
            };
        }
        let history: readonly Sample[];
        try {
            history = await historyOf(sample, context, machine, {
                chosen: newest(streak),
                name: samples,
            });
        } catch (error) {
            throw unreadable.because(name, error);
        }
        const { overloaded: limit } = configurationOf(configuration, machine);
        const last = history.at(-1);
        const verdict = overloaded(
            history.map((each) => each.busy),
            limit,
        );
        if (last?.busy === undefined || verdict !== true) {
            this.#kept.delete(name);
            return verdict === false
                ? { machine: name, cause: 'not-overloaded' }
                : {
                      machine: name,
                      cause: 'not-known',
                      why: 'its last three samples were not all read',
                  };
        }
        const kept = this.#kept.get(name);
        if (kept?.at === last.at) {
            return await kept.answer;
        }
        const answer = this.#asked(context, machine, last.busy);
        this.#kept.set(name, { answer, at: last.at });
        const answered = await answer;
        if (context.signal.aborted) {
            this.#kept.delete(name);
        }
        return answered;
    }

    async #asked(context: Context, machine: Machine, busy: number): Promise<Cause> {
        const at = machine.now();
        const base = { machine: machine.name(), at, busy };
        try {
            const load = await this.#weigher.programs(context, machine);
            const { programs, why } = explaining(load, busy);
            const read = { ...base, over: load.over, used: load.used };
            return programs.length === 0
                ? { ...read, cause: 'unexplained', why }
                : { ...read, cause: 'programs', programs };
        } catch (error) {
            const why = error instanceof Error ? error.message : String(error);
            return { ...base, cause: 'not-known', why };
        }
    }
}
