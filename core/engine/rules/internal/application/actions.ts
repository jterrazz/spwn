import { marshal } from '../../../../kernel/call/json.ts';
import { withheld } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { open } from '../../../../kernel/record/record.ts';
import type { Shelf } from '../../../../kernel/record/record.ts';
import { day, nights } from '../../contract/rules.ts';
import type { Id } from '../../contract/rules.ts';
import { expired, pressure, windowOf } from '../domain/policy.ts';
import type { Bench } from '../domain/policy.ts';
import type { Rules } from './rules.ts';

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
    readonly remove: (id: string) => Promise<void>;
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
            const elapsed = this.#now() - start;
            await this.#rules.journal.keep(context, calls[id], ended, {
                actor: 'upkeep',
                rule: id,
                took: Math.max(0, Math.round(elapsed)),
            });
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
        let taken = false;
        await this.#book.amend(context, key, (last) => {
            taken = last?.date !== date;
            return new TextEncoder().encode(marshal({ kind: day.kind, date }));
        });
        return taken;
    }

    async night(parent: Context, target: Target): Promise<void> {
        const context = withheld(parent);
        const ids: Id[] = ['difference', 'security'];
        if (target.host) {
            ids.push('old-benches');
            if (target.at.getDay() === 0) {
                ids.push('images');
            }
        }
        let date: string | undefined;
        const window = async (): Promise<string> => {
            const fallback = await this.#rules.show(context);
            return windowOf(target.at, (await target.hour()) ?? fallback.at);
        };
        for (const id of ids) {
            if (context.signal.aborted || !(await this.#rules.on(context, id))) {
                continue;
            }
            date ??= await window();
            if (date === '') {
                return;
            }
            await this.#run(context, target, id, date);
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
                await this.#record(context, id, async () => {
                    await run(context, target, id);
                }).catch(() => undefined);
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
                if (
                    expired(one, target.at.getTime() - Date.parse(one.made)) &&
                    !context.signal.aborted
                ) {
                    await target.remove(one.id);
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
