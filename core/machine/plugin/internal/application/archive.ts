import type { Machine, Ran } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { unfinished } from '../../../../kernel/confirmation/counting.ts';
import { sharedOf } from '../../../../kernel/confirmation/sharing.ts';
import { listDownloading, stepFailed } from '../../contract/modes.ts';
import { progressOf, unrefreshed } from '../domain/unrefreshed.ts';
import { readsOf } from './reads.ts';

// invariant: a plan reads the version apt's archive holds now, never the machine's lists as the image left them,
// without root and without touching those lists: apt runs as the user, on lists and a cache of its own (`refreshing`),
// refreshed once for the plan, then asked each name. So the version a plan shows is the one the carry, which
// refreshes the machine's lists as root then pins it, installs; one that moves between the two is still refused at the
// carry (`still`; QA-FINAL's N2, plan amendment 156). An archive that cannot be read so refuses the plan as
// `plugins.step-failed`. The folder stays for the next plan, and is emptied with `/tmp` when the machine starts.
//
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

// value: the status the script below ends with while the refresh goes on.
const goesOn = 75;

// value: what refreshes the lists plans read, as the user, in one folder kept between plans, which is the user's alone
// or is refused: one refresh at a time, joined by whoever asks, that outlives the read which started it and is killed
// after half an hour. It prints the folder, then what apt said, and ends as apt did; or, 15 s later, how far apt is.
// Refreshed again, apt fetches only what changed and resumes what was cut. It is started in the folder and names it
// from there, so one whose folder was emptied under it (`/tmp` cleaned) ends, and never writes into the one made after.
export const refreshing = [
    'umask 077; export LC_ALL=C',
    'd="/tmp/spwn-apt-$(id -u)"',
    'mkdir "$d" 2>/dev/null',
    `[ "$(stat -c '%F %u %a' "$d" 2>/dev/null)" = "directory $(id -u) 700" ] || { echo "E: $d is not a folder of this user alone"; exit 1; }`,
    'mkdir -p "$d/lists/partial" "$d/cache/archives/partial" && : >>"$d/lock" || { echo "E: $d cannot be written"; exit 1; }',
    'exec 9<"$d/lock"',
    'if flock -n 9; then',
    'rm -f "$d/exit" "$d/progress"',
    `setsid sh -c 'cd "$1" && timeout -k 10 1800 apt-get -q -o APT::Status-Fd=3 -o Dir::State::Lists=./lists -o Dir::Cache=./cache update 3>progress; echo $? >exit' sh "$d" </dev/null >"$d/said" 2>&1 &`,
    'fi',
    'exec 9<&- 8<"$d/lock"',
    `flock -s -w 15 8 || { echo "$d"; tail -n 1 "$d/progress" 2>/dev/null; exit ${String(goesOn)}; }`,
    '[ -e "$d/exit" ] || { echo "E: $d was emptied during the refresh"; exit 1; }',
    'echo "$d"',
    'cat "$d/said"',
    'exit "$(cat "$d/exit")"',
].join('\n');

// invariant: a read that has to answer in time says that the lists are still coming, and how far apt says it is; an act
// waits for them. A machine the first command of a plan cannot reach is said as the run refused it (a stopped machine,
// `machine.not-running`), never as a step.
async function refreshed(context: Context, machine: Machine): Promise<Ran> {
    for (;;) {
        const ran = await machine.run(context, '/bin/sh', '-c', refreshing);
        if (ran.exit !== goesOn) {
            return ran;
        }
        const why = listDownloading.of(`${machine.name()}${progressOf(ran.output)}`);
        if (unfinished(context, why)) {
            throw why;
        }
    }
}

// value: the folder of the lists, refreshed now, or the refusal of a refresh that failed.
async function made(context: Context, machine: Machine, plugin: string): Promise<string> {
    const ran = await refreshed(context, machine);
    const said = ran.output.split('\n');
    const at = said[0] ?? '';
    const why = unrefreshed(ran.exit, said);
    if (why !== '' || !temporary.test(at) || at.split('/').includes('..')) {
        const told = why === '' ? 'the machine did not say where it is' : why;
        throw stepFailed.of(`${plugin}: apt's archive could not be read as the user: ${told}`);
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

// invariant: a plan that asks apt nothing refreshes nothing, and the keys of one file share one refresh.
export async function reading<T>(
    context: Context,
    machine: Machine,
    read: (lists: Lists) => Promise<T>,
): Promise<T> {
    return await read(
        sharedOf(context) === undefined ? refreshedOnce(machine) : sharedLists(context, machine),
    );
}
