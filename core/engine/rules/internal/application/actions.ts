import { marshal } from '../../../../kernel/call/json.ts';
import { withheld } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { open } from '../../../../kernel/record/record.ts';
import type { Shelf } from '../../../../kernel/record/record.ts';
import { day, nights } from '../../contract/rules.ts';
import type { Id } from '../../contract/rules.ts';
import { expired, pressure } from '../domain/policy.ts';
import type { Bench } from '../domain/policy.ts';
import type { Rules } from './rules.ts';
import { calendar, windowOf } from './window.ts';

type Probe = () => Promise<boolean>;
type Space = () => Promise<{ readonly total: number; readonly free: number }>;
export type Target = {
    readonly at: Date;
    readonly host: boolean;
    readonly creation: (context: Context) => Promise<string>;
    readonly hour: () => Promise<string | undefined>;
    readonly differs: Probe;
    readonly security: () => Promise<void>;
    readonly alone: () => (() => void) | undefined;
    readonly machines: () => Promise<readonly Bench[]>;
    readonly images: () => Promise<readonly string[]>;
    readonly remove: (one: Bench) => Promise<void>;
    readonly free: (image: string) => Promise<void>;
};

const calls = {
    accounts: 'rules.accounts',
    disk: 'rules.disk',
    difference: 'machinefile.list',
    security: 'rules.security',
    'old-benches': 'machines.cleanup',
    images: 'images.delete',
} as const;

export class Actions {
    readonly #book;
    readonly #rules: Rules;
    readonly #now: () => number;

    constructor(shelf: Shelf, rules: Rules, now: () => number) {
        this.#book = open(nights, day, shelf);
        this.#rules = rules;
        this.#now = now;
    }

    async #record<T>(context: Context, id: Id, work: () => Promise<T>): Promise<T> {
        const start = this.#now();
        let ended: unknown;
        try {
            return await work();
        } catch (error) {
            ended = error;
            throw error;
        } finally {
            await this.#write(context, id, start, ended);
        }
    }

    async #write(context: Context, id: Id, start: number, ended: unknown): Promise<void> {
        try {
            const elapsed = this.#now() - start;
            await this.#rules.journal.keep(context, calls[id], ended, {
                actor: 'upkeep',
                rule: id,
                took: Math.max(0, Math.round(elapsed)),
            });
        } catch {
            throw new Error(`Could not record the ${id} rule in the journal.`);
        }
    }

    async disk(context: Context, wanted: number, read: Space): Promise<string> {
        if (!(await this.#rules.on(context, 'disk'))) {
            return '';
        }
        return await this.#record(context, 'disk', async () => {
            const { free, total } = await read();
            return pressure(free, total, wanted);
        });
    }

    async denied(context: Context, bench: Probe): Promise<boolean> {
        return (
            (await this.#rules.on(context, 'accounts')) &&
            (await this.#record(context, 'accounts', bench))
        );
    }

    async findings(context: Context, differs: Probe) {
        return (await this.#rules.on(context, 'difference')) && (await differs())
            ? [
                  {
                      says: 'This machine differs from its Machinefile.',
                      repair: 'Review the Machinefile diff and apply the changes you want.',
                  },
              ]
            : [];
    }

    async #take(context: Context, key: string, date: string): Promise<boolean> {
        const deferred = new Error('This night or a later one was already claimed.');
        try {
            await this.#book.amend(context, key, (last) => {
                if (last !== undefined && !(calendar(date) > calendar(last.date))) {
                    throw deferred;
                }
                return new TextEncoder().encode(marshal({ kind: day.kind, date }));
            });
            return true;
        } catch (error) {
            if (error === deferred) {
                return false;
            }
            throw error;
        }
    }

    async night(parent: Context, target: Target): Promise<void> {
        const context = withheld(parent);
        const ids: Id[] = ['difference', 'security'];
        if (target.host) {
            ids.push('old-benches', 'images');
        }
        let window: ReturnType<typeof windowOf>;
        for (const id of ids) {
            if (context.signal.aborted || !(await this.#rules.on(context, id))) {
                continue;
            }
            if (!window) {
                const fallback = await this.#rules.show(context);
                window = windowOf(target.at, (await target.hour()) ?? fallback.at);
                if (!window) {
                    return;
                }
            }
            if (id !== 'images' || window.sunday) {
                await this.#run(context, target, id, window.date);
            }
        }
    }

    async #run(context: Context, target: Target, id: Id, date: string): Promise<void> {
        const exclusive = id === 'images' || id === 'old-benches';
        const release = exclusive ? target.alone() : undefined;
        if (exclusive && release === undefined) {
            return;
        }
        try {
            if (
                (await this.#take(context, `${await target.creation(context)}/${id}`, date)) &&
                (await this.#rules.on(context, id))
            ) {
                const start = this.#now();
                const ended: unknown = await run(context, target, id).catch(
                    (error: unknown) => error,
                );
                await this.#write(context, id, start, ended);
            }
        } finally {
            release?.();
        }
    }
}

async function run(context: Context, target: Target, id: Id): Promise<void> {
    if (id === 'difference') {
        await target.differs();
    } else if (id === 'security') {
        await target.security();
    } else {
        const machines = await target.machines();
        if (id === 'old-benches') {
            for (const one of machines) {
                if (expired(one) && !context.signal.aborted) {
                    await target.remove(one);
                }
            }
        } else if (id === 'images') {
            const used = new Set(machines.flatMap((one) => [one.id, one.image]));
            for (const image of await target.images()) {
                if (!used.has(image) && !context.signal.aborted) {
                    await target.free(image);
                }
            }
        }
    }
}
