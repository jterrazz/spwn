import type { Machine, Ran } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Provider } from '../../contract/provider.ts';
import { inC } from '../domain/spoken.ts';
import { globallyKept } from './later.ts';
import type { Words } from './reads.ts';

// value: a question a plan asks a machine, and what the machine answered.
export type Answer = readonly [Words, Ran];

// value: how many questions a plan asks a machine at once, of a manager that answers one name at a time.
const atOnce = 4;

// value: the statuses past which a run says nothing of the names asked: a program not found or not run, a signal, a
// connection lost.
const unran = 126;

// value: the most names one read asks, so the answer of them all stays far below the mebibyte a run keeps of what a
// guest prints.
const mostNames = 40;

// value: the fewest names a read asks together.
const pair = 2;

type Grouping = {
    readonly group: readonly string[];
    readonly options: readonly string[];
    readonly provider: Provider;
};

// value: what one read of a group of names says: the answer of each; that it failed; or nothing, from a manager that did
// not run or whose words are not read.
async function together(
    context: Context,
    machine: Machine,
    { group, options, provider }: Grouping,
): Promise<'failed' | 'silent' | ReadonlyMap<string, string>> {
    const words = provider.newest?.asks(group, options);
    if (words === undefined) {
        return 'silent';
    }
    const ran = await machine.run(context, ...inC(words));
    if (ran.exit !== 0) {
        return ran.exit < 0 || ran.exit >= unran ? 'silent' : 'failed';
    }
    const read = provider.exact?.apart?.(group, ran.output);
    return read === undefined || read.size === 0 ? 'silent' : read;
}

// value: what a manager answers of one name, asked as the plan asks it, and whether it holds that name.
async function single(
    context: Context,
    machine: Machine,
    { group, options, provider }: Grouping,
): Promise<undefined | { readonly holds: boolean; readonly ran: Ran }> {
    const [name = ''] = group;
    const { exact } = provider;
    if (exact === undefined) {
        return undefined;
    }
    const ran = await machine.run(context, ...inC(exact.asks(name, options)));
    return { holds: ran.exit === 0 && exact.holds(name, ran.output) !== '', ran };
}

type Doubt = Grouping & {
    readonly found: Map<string, Ran>;
    readonly together: Map<string, number>;
};

// invariant: a read of several names that fails says neither which name failed it nor whether a name did, so its first
// name is asked alone, once for the plan. One that fails too ends it: the plan refuses on that answer, and asks for no
// other name. One that is held leaves the group in doubt: the next two are asked together, then as many as half of the
// group that failed, and half again after each failure, so a manager that fails only long reads is still asked little.
// How many names a manager was last asked together after a failure (`together`) holds for the whole plan.
//
// value: how many names of the group are answered, and how many are asked together next; nothing when no more are.
async function doubted(
    context: Context,
    machine: Machine,
    { found, together: sizes, ...grouping }: Doubt,
): Promise<undefined | { readonly answered: number; readonly size: number }> {
    const { group, provider } = grouping;
    const again = sizes.has(provider.key);
    const size = Math.ceil(group.length / 2);
    sizes.set(provider.key, size);
    if (again || size < pair) {
        return { answered: 0, size };
    }
    const first = await single(context, machine, grouping);
    if (first !== undefined) {
        found.set(group[0] ?? '', first.ran);
    }
    return first?.holds === true ? { answered: 1, size: pair } : undefined;
}

// invariant: the names are asked in as few reads as the manager answers. Once two names together fail, nothing more is
// asked here: the plan asks each name left alone, in its order, up to the first its manager does not hold. A manager
// that did not run, or whose words say nothing, is asked no more either.
export async function several(
    context: Context,
    machine: Machine,
    provider: Provider,
    asked: {
        readonly names: readonly string[];
        readonly options: readonly string[];
        readonly together: Map<string, number>;
    },
): Promise<ReadonlyMap<string, Ran>> {
    const { names, options, together: sizes } = asked;
    const found = new Map<string, Ran>();
    let at = 0;
    let size = sizes.get(provider.key) ?? mostNames;
    while (at + 1 < names.length && size >= pair) {
        const grouping = { group: names.slice(at, at + size), options, provider };
        const read = await together(context, machine, grouping);
        if (read === 'silent') {
            return found;
        }
        if (read === 'failed') {
            const next = await doubted(context, machine, { ...grouping, found, together: sizes });
            if (next === undefined) {
                return found;
            }
            at += next.answered;
            ({ size } = next);
            continue;
        }
        for (const [name, output] of read) {
            found.set(name, { exit: 0, output });
        }
        at += grouping.group.length;
        size = sizes.get(provider.key) ?? mostNames;
    }
    return found;
}

// value: the names of a manager that keeps no record it does not hold yet, which alone a plan asks it for.
export async function missing(
    context: Context,
    machine: Machine,
    provider: Provider,
    names: readonly string[],
): Promise<readonly string[]> {
    const { globals } = provider;
    if (globals === undefined) {
        return names;
    }
    const wanted: string[] = [];
    for (const name of names) {
        const kept = await globallyKept(context, machine, globals, [name]);
        if (!kept.holds) {
            wanted.push(name);
        }
    }
    return wanted;
}

// invariant: each question is asked alone, a few at a time; once one could not be asked, no other is.
export async function apiece(
    context: Context,
    machine: Machine,
    open: readonly Words[],
): Promise<readonly Answer[]> {
    const waiting = [...open];
    const answers: Answer[] = [];
    const asking = async (): Promise<void> => {
        for (let next = waiting.shift(); next !== undefined; next = waiting.shift()) {
            const ran = await machine.run(context, ...next).catch(() => undefined);
            if (ran === undefined) {
                waiting.length = 0;
                return;
            }
            answers.push([next, ran]);
        }
    };
    await Promise.all(Array.from({ length: atOnce }, asking));
    return answers;
}
