import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { meanwhile } from '../../../../kernel/confirmation/counting.ts';
import { sharedOf } from '../../../../kernel/confirmation/sharing.ts';
import { stepFailed } from '../../contract/modes.ts';
import { unrefreshed } from '../domain/unrefreshed.ts';
import { readsOf } from './reads.ts';

// value: the lists a manager is asked from: the machine's own, as they stand, or apt's archive as it stands now, read
// into a folder of their own (`reading`); `options` are the words that point apt at them, none for the machine's.
export type Lists = {
    readonly options: (context: Context, plugin: string) => Promise<readonly string[]>;
};

// value: the machine's own lists, as they stand: what a carry asks again once its refresh ran.
export const own: Lists = { options: async () => await Promise.resolve([]) };

// value: where the script says the lists are: absolute, of letters, digits and `._-` alone, so it is one word apt reads.
const temporary = /^\/[\w./-]+$/u;

// value: the words that point apt at the lists and the cache of the folder plans keep.
function optionsOf(at: string): readonly string[] {
    return ['-o', `Dir::State::Lists=${at}/lists`, '-o', `Dir::Cache=${at}/cache`];
}

// value: what refreshes the lists plans read, as the user, in one folder kept between plans: one refresh at a time,
// joined by whoever asks, that outlives the read which started it, half an hour at most. It prints the folder, then
// what apt said, and ends as apt did. Refreshed again, apt fetches only what changed and resumes what was cut.
export const refreshing = [
    'umask 077',
    'd="/tmp/spwn-apt-$(id -u)"',
    'mkdir "$d" 2>/dev/null',
    '[ -d "$d" ] && [ ! -L "$d" ] && [ -O "$d" ] || { echo "E: $d belongs to another user"; exit 1; }',
    'mkdir -p "$d/lists/partial" "$d/cache/archives/partial" && exec 9>>"$d/lock" || { echo "E: $d cannot be written"; exit 1; }',
    'if flock -n 9; then',
    'rm -f "$d/exit"',
    `setsid sh -c 'LC_ALL=C timeout 1800 apt-get -q -o Dir::State::Lists="$1/lists" -o Dir::Cache="$1/cache" update; echo $? >"$1/exit"' sh "$d" </dev/null >"$d/said" 2>&1 &`,
    'fi',
    'exec 9>&- 8<"$d/lock"',
    'flock -s 8',
    'echo "$d"',
    'cat "$d/said"',
    'exit "$(cat "$d/exit" 2>/dev/null || echo 1)"',
].join('\n');

// value: the folder of the lists, refreshed now, or the refusal of a refresh that failed. A machine the first command
// of a plan cannot reach is said as the run refused it (a stopped machine, `machine.not-running`), never as a step.
async function made(context: Context, machine: Machine, plugin: string): Promise<string> {
    const ran = await meanwhile(
        context,
        `Ubuntu's package list is still downloading on ${machine.name()}. Ask again in a moment`,
        machine.run(context, '/bin/sh', '-c', refreshing),
    );
    const [at = '', ...said] = ran.output.split('\n');
    const why = unrefreshed(ran.exit, ran.exit === 0 ? said : [at, ...said]);
    if (why !== '' || !temporary.test(at) || at.split('/').includes('..')) {
        throw stepFailed.of(`${plugin}: apt's archive could not be read as the user: ${why}`);
    }
    return at;
}

// value: the lists of one plan, refreshed at the first question it asks apt.
function refreshedOnce(machine: Machine): Lists {
    let folder: Promise<string> | undefined;
    return {
        options: async (asking, plugin) => {
            folder ??= made(asking, machine, plugin);
            return optionsOf(await folder);
        },
    };
}

// value: the lists the keys of a plan share, kept with what else they read of the machine.
function sharedLists(context: Context, machine: Machine): Lists {
    const reads = readsOf(context, machine);
    if (reads.lists !== undefined) {
        return reads.lists;
    }
    reads.lists = refreshedOnce(machine);
    return reads.lists;
}

// invariant: a plan reads the version apt's archive holds now, never the machine's lists as the image left them,
// without root and without touching those lists: apt runs as the user, on lists and a cache of its own (`refreshing`),
// refreshed once for the plan, then asked each name. So the version a plan shows is the one the carry, which
// refreshes the machine's lists as root then pins it, installs; one that moves between the two is still refused at the
// carry (`still`; QA-FINAL's N2, plan amendment 156). An archive that cannot be read so refuses the plan as
// `plugins.step-failed`. A plan that asks apt nothing refreshes nothing. The folder stays for the next plan, and is
// emptied with `/tmp` when the machine starts. The keys of one file share one refresh (`sharedLists`).
export async function reading<T>(
    context: Context,
    machine: Machine,
    read: (lists: Lists) => Promise<T>,
): Promise<T> {
    return await read(
        sharedOf(context) === undefined ? refreshedOnce(machine) : sharedLists(context, machine),
    );
}
