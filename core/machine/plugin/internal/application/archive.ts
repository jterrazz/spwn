import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { sharedOf } from '../../../../kernel/confirmation/sharing.ts';
import type { Shared } from '../../../../kernel/confirmation/sharing.ts';
import { stepFailed } from '../../contract/modes.ts';

// value: the lists a manager is asked from: the machine's own, as they stand, or apt's archive as it stands now, read
// into a folder of the plan's own (`archive`); `options` are the words that point apt at them, none for the machine's.
export type Lists = {
    readonly options: (context: Context, plugin: string) => Promise<readonly string[]>;
};

// value: the machine's own lists, as they stand: what a carry asks again once its refresh ran.
export const own: Lists = { options: async () => await Promise.resolve([]) };

// value: a folder `mktemp -d` answers: absolute, of letters, digits and `._-` alone, so it is one word apt reads.
const temporary = /^\/[\w./-]+$/u;

// value: the words that point apt at the lists and the cache of a folder of the plan's own.
function optionsOf(at: string): readonly string[] {
    return ['-o', `Dir::State::Lists=${at}/lists`, '-o', `Dir::Cache=${at}/cache`];
}

async function removed(context: Context, machine: Machine, at: string): Promise<void> {
    await machine.run(context, 'rm', '-rf', '--', at).catch(() => undefined);
}

// value: the folder of a plan's own, made by `mktemp -d` as the user, holding apt's archive refreshed into it; one
// whose refresh failed is removed before the refusal. A machine its `mktemp` cannot reach, the first command a plan of
// a Linux runs there, is said as the run refused it (a stopped machine, `machine.not-running`), never as a step.
async function made(context: Context, machine: Machine, plugin: string): Promise<string> {
    const said = `${plugin}: apt's archive could not be read as the user`;
    const ran = await machine.run(context, 'mktemp', '-d');
    const at = ran.exit === 0 ? ran.output.trim() : '';
    if (!temporary.test(at) || at.split('/').includes('..')) {
        throw stepFailed.of(`${said}: mktemp -d (exit ${String(ran.exit)})`);
    }
    const steps: readonly (readonly string[])[] = [
        ['mkdir', '-p', `${at}/lists/partial`, `${at}/cache/archives/partial`],
        ['apt-get', '-qq', ...optionsOf(at), 'update'],
    ];
    for (const words of steps) {
        const step = await machine.run(context, ...words).catch(() => undefined);
        if (step?.exit !== 0) {
            await removed(context, machine, at);
            throw stepFailed.of(`${said}: ${words.join(' ')} (exit ${String(step?.exit ?? 1)})`);
        }
    }
    return at;
}

// value: the lists the keys of each plan still read share, by the machine they are of.
const shared = new WeakMap<Shared, Map<Machine, Lists>>();

function sharedLists(context: Context, machine: Machine, plan: Shared): Lists {
    const kept = shared.get(plan) ?? new Map<Machine, Lists>();
    const held = kept.get(machine);
    if (held !== undefined) {
        return held;
    }
    let folder: Promise<string> | undefined;
    plan.ending(async () => {
        const at = await folder?.catch(() => undefined);
        if (at !== undefined) {
            await removed(context, machine, at);
        }
    });
    const lists: Lists = {
        options: async (asking, plugin) => {
            folder ??= made(asking, machine, plugin);
            return optionsOf(await folder);
        },
    };
    shared.set(plan, kept.set(machine, lists));
    return lists;
}

// invariant: a plan reads the version apt's archive holds now, never the machine's lists as the image left them,
// without root and without touching those lists: apt runs as the user, its lists and its cache in a folder of the
// plan's own that `mktemp -d` makes, refreshed there once (`apt-get update`), then asked each name; the folder is
// removed once the plan is read, however the read ended. So the version a plan shows is the one the carry, which
// refreshes the machine's lists as root then pins it, installs; one that moves between the two is still refused at the
// carry (`still`; QA-FINAL's N2, plan amendment 156). An archive that cannot be read so refuses the plan as
// `plugins.step-failed`. A plan that asks apt nothing makes no folder. The keys of one file read one archive, removed
// once the last of them is planned (`sharedLists`).
export async function reading<T>(
    context: Context,
    machine: Machine,
    read: (lists: Lists) => Promise<T>,
): Promise<T> {
    const plan = sharedOf(context);
    if (plan !== undefined) {
        return await read(sharedLists(context, machine, plan));
    }
    let folder: Promise<string> | undefined;
    const lists: Lists = {
        options: async (asking, plugin) => {
            folder ??= made(asking, machine, plugin);
            return optionsOf(await folder);
        },
    };
    try {
        return await read(lists);
    } finally {
        const at = await folder?.catch(() => undefined);
        if (at !== undefined) {
            await removed(context, machine, at);
        }
    }
}
