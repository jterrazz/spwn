import { marshal } from '../../../../kernel/call/json.ts';
import { withheld } from '../../../../kernel/confirmation/confirmation.ts';
import { recording, recordTarget } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { doing } from '../../../../kernel/confirmation/doing.ts';
import { several } from '../../../../kernel/failure/several.ts';
import { open } from '../../../../kernel/record/record.ts';
import type { Shelf } from '../../../../kernel/record/record.ts';
import { day, nights, strange, unproved } from '../../contract/rules.ts';
import type { Id } from '../../contract/rules.ts';
import { expired, pressure } from '../domain/policy.ts';
import type { Bench, Candidate } from '../domain/policy.ts';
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
    // value: what holds the engine whole for the moment a night is claimed, or one image alone while it is freed; none when
    // an act holds it.
    readonly alone: (...images: readonly string[]) => (() => void) | undefined;
    readonly machines: () => Promise<readonly Bench[]>;
    readonly images: () => Promise<readonly Candidate[]>;
    readonly remove: (one: Bench) => Promise<void>;
    readonly free: (image: Candidate) => Promise<void>;
};

const calls = {
    accounts: 'rules.accounts',
    disk: 'rules.disk',
    difference: 'machinefile.list',
    security: 'rules.security',
    'old-benches': 'machines.cleanup',
    images: 'images.delete',
} as const;

// value: the acts a rule does as it runs at night, as a person would call them: each says at least when it last ran, one
// that installs what the system asks for runs a command on its machine, and two let go of what nobody uses.
const does: Readonly<Record<Id, readonly string[]>> = {
    accounts: [],
    difference: ['rules.difference'],
    disk: [],
    images: ['rules.images', 'images.delete'],
    'old-benches': ['rules.old-benches', 'machines.cleanup'],
    security: ['rules.security', 'machines.exec'],
};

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

    async denied(context: Context, bench: Probe, machine = ''): Promise<boolean> {
        return (
            (await this.#rules.forMachine(context, 'accounts', machine)) &&
            (await this.#record(context, 'accounts', bench))
        );
    }

    async findings(context: Context, differs: Probe, machine = '') {
        return (await this.#rules.forMachine(context, 'difference', machine)) && (await differs())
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
        const ids: Id[] = target.host
            ? ['difference', 'security', 'old-benches', 'images']
            : ['difference', 'security'];
        let window: ReturnType<typeof windowOf>;
        const failed: Id[] = [];
        const guest = await guestOf(context, target);
        for (const id of ids) {
            if (context.signal.aborted || !(await this.#rules.on(context, id, guest))) {
                continue;
            }
            if (!window) {
                const fallback = await this.#rules.show(context);
                window = windowOf(target.at, (await target.hour()) ?? fallback.at);
                if (!window) {
                    break;
                }
            }
            if (
                (id !== 'images' || window.sunday) &&
                (await this.#run(context, target, id, { date: window.date, guest }))
            ) {
                failed.push(id);
            }
        }
        if (failed.length) {
            throw new Error(
                `Review ${failed.join(', ')} manually. Upkeep could not verify or remove every guest.`,
            );
        }
    }

    async #run(
        context: Context,
        target: Target,
        id: Id,
        { date, guest }: { readonly date: string; readonly guest: string },
    ): Promise<boolean> {
        const exclusive = id === 'images' || id === 'old-benches';
        const key = `${guest || (await target.creation(context))}/${id}`;
        const claim = async (): Promise<boolean> => await this.#take(context, key, date);
        const claimed = await (exclusive ? holding(target.alone(), claim) : claim());
        if (!claimed || !(await this.#rules.on(context, id, guest))) {
            return false;
        }
        const start = this.#now();
        const line = recording(context, calls[id]);
        return await doing(context, does[id], async () => {
            const ended: unknown = await run(context, target, id, (name) => {
                recordTarget(line, calls[id], name);
            }).catch((error: unknown) => error);
            await this.#write(line, id, start, ended);
            return exclusive && ended !== undefined;
        });
    }
}

async function guestOf(context: Context, target: Target): Promise<string> {
    return target.host ? '' : await target.creation(context);
}

// value: the longest name the journal keeps, in letters.
const longest = 64;

// value: the first of several machines and how many more there are, so it never passes for the only one; its name is cut
// before the count is.
function amongst(first: string, others: number): string {
    const more = others === 0 ? '' : ` and ${others} other${others === 1 ? '' : 's'}`;
    const letters = Array.from(first);
    const room = longest - more.length;
    return `${letters.length > room ? `${letters.slice(0, room - 1).join('')}…` : first}${more}`;
}

function namesOf(rows: readonly Bench[]): readonly string[] {
    return rows.map((one) => one.name ?? one.id);
}

// invariant: every machine a clean-up could not prove is named in its failure, one whose guest is another apart from one
// nothing can tell, and its line in the journal names the first and says how many more.
function left(machines: readonly Bench[], about: (name: string) => void): void {
    const kept = machines.filter((one) => one.manual === true);
    const [doubted, others] = [
        namesOf(kept.filter((one) => one.other !== true)),
        namesOf(kept.filter((one) => one.other === true)),
    ];
    const names = [...doubted, ...others];
    if (names[0] === undefined) {
        return;
    }
    about(amongst(names[0], names.length - 1));
    const failures = [
        ...(doubted.length === 0 ? [] : [unproved.of(doubted.join(', '))]),
        ...(others.length === 0 ? [] : [strange.of(others.join(', '))]),
    ];
    throw several(failures, names.join(', '));
}

async function run(
    context: Context,
    target: Target,
    id: Id,
    about: (name: string) => void,
): Promise<void> {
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
            left(machines, about);
        } else if (id === 'images') {
            await reclaim(context, target, machines);
        }
    }
}

// invariant: a clean-up is claimed only while no act runs, and holds the engine whole no longer than that: each image it
// frees is then held by itself, its use read again under that hold, so an act on anything else never waits for the
// night. What an act holds is left to the next night: the work is not done, and the answer is false.
async function holding(
    release: ReturnType<Target['alone']>,
    work: () => Promise<boolean>,
): Promise<boolean> {
    if (release === undefined) {
        return false;
    }
    try {
        return await work();
    } finally {
        release();
    }
}

async function reclaim(context: Context, target: Target, machines: readonly Bench[]) {
    const used = new Set(machines.flatMap((one) => [one.id, one.image]));
    const images = await target.images();
    for (const image of images) {
        if (image.guest && !used.has(image.name) && !context.signal.aborted) {
            await holding(target.alone(image.name), async () => {
                const latest = await target.machines();
                if (!latest.some((one) => one.id === image.name || one.image === image.name)) {
                    await target.free(image);
                }
                return true;
            });
        }
    }
    if (images.some((one) => !one.guest)) {
        throw new Error('Review image ownership manually.');
    }
}
