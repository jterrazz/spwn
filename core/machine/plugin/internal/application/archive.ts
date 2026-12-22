import type { Machine, Ran } from '../../../../extension/machine.ts';
import { leaf } from '../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { unfinished } from '../../../../kernel/confirmation/counting.ts';
import { sharedOf } from '../../../../kernel/confirmation/sharing.ts';
import { listDownloading, stepFailed } from '../../contract/modes.ts';
import { agedOf, nowhere, progressOf, silence, unrefreshed } from '../domain/unrefreshed.ts';
import { readsOf } from './reads.ts';

// invariant: a plan reads the version apt's archive holds now, never the machine's lists as the image left them,
// without root and without touching those lists: apt runs as the user, on lists and a cache of its own (`refreshing`),
// refreshed once for the plan, then asked each name. So the version a plan shows is the one the carry, which
// refreshes the machine's lists as root then pins it, installs; one that moves between the two is still refused at the
// carry (`still`; QA-FINAL's N2, plan amendment 156). An archive that cannot be read so refuses the plan as
// `plugins.step-failed`. The folder stays for the next plan.
//
// value: the lists a manager is asked from: the machine's own, as they stand, or apt's archive as it stands now, read
// into a folder of their own (`reading`); `options` are the words that point apt at them, none for the machine's.
export type Lists = {
    readonly options: (context: Context, plugin: string) => Promise<readonly string[]>;
};

// value: apt's archive as one plan reads it: `aged` is what the plan says, once, of lists it read that are old because
// their source did not answer, empty when there is nothing to say.
export type Archive = Lists & { readonly aged: () => Promise<string> };

// value: the machine's own lists, as they stand: what a carry asks again once its refresh ran.
export const own: Lists = { options: async () => await Promise.resolve([]) };

// value: where the script says the lists are: absolute, of letters, digits, spaces and `._@+~-` alone, which apt reads as
// they are written.
const temporary = /^\/[\p{L}\p{N} ._/@+~-]+$/u;

// value: the words that point apt at the lists and the cache of the folder plans keep.
function optionsOf(at: string): readonly string[] {
    return ['-o', `Dir::State::Lists=${at}/lists`, '-o', `Dir::Cache=${at}/cache`];
}

// value: the status the script below ends with while the refresh goes on.
const goesOn = 75;

// value: what keeps, by the source it names, the second each source last answered whole: an address and a suite, with no
// word of the file apt asked it for. A source that was refused keeps the second it had, and so does each when a list
// was lost or apt names an error.
const answered = [
    '{ how = $1; sub(/:.*/, "", how); what = $0; sub(/^[^ ]* /, "", what) }',
    String.raw`FILENAME == "said" { release = sub(/ (InRelease|Release|Release.gpg)( \[[^]]*\])?$/, "", what)`,
    'if (how == "E") broken = 1',
    'if (how == "Err") { if (release) lost[what] = 1; else broken = 1 }',
    'if (release && (how == "Hit" || how == "Get")) came[what] = 1; next }',
    '{ at[what] = $1 }',
    'END { for (one in came) if (!broken && !(one in lost)) at[one] = now; for (one in at) print at[one], one }',
].join('\n');

// value: what keeps, by the way to it and its name, the second each server was found silent: none of its lists came, and
// apt gives no answer of it. One passed over keeps the second it had. Nothing is kept of a refresh that reached no
// server, whose machine was off the network.
export const silent = [
    String.raw`function server(at, p, h) { split(at, p, "/"); h = p[3]; sub(/^.*@/, "", h); sub(/:[0-9]+$/, "", h)`,
    'if (p[1] !~ /^https?:$/ || h !~ /^[A-Za-z0-9.-]+$/) return ""; sub(/:/, "", p[1]); return p[1] " " h }',
    'FILENAME == "silent" { was[$2 " " $3] = $1; next }',
    '/^(Hit|Get):/ { live[server($2)] = 1; reached = 1 }',
    '/^Err:/ { lost = server($2); next }',
    `lost != "" && /^  / { if ($0 ~ /^ *(${silence})([^A-Za-z0-9]|$)/) dead[lost] = 1; else live[lost] = 1 }`,
    '{ lost = "" }',
    'END { if (reached) for (one in dead) if (!(one in live)) print (one in was ? was[one] : now), one }',
].join('\n');

// value: how long a server found silent is passed over, in seconds: an hour, or a minute when a person asks for what is
// new (`plugins update`), long enough for the read that ends the refresh it started.
const passedOver = { anew: 60, kept: 3600 } as const;

// value: what refreshes the lists plans read, as the user, in one folder of the user's own caches kept between plans,
// which is the user's alone or is refused: one refresh at a time, joined by whoever asks, that outlives the read which
// started it and is killed after half an hour. It prints the folder, what apt said and how long ago each source last
// answered, and ends as apt did; or, 15 s later, how far apt is, and nothing of it while no source has answered.
// Refreshed again, apt fetches only what changed and resumes what was cut. It is started in the folder and names it
// from there, so one whose folder was emptied under it ends, and never writes into the one made after. The folder is
// below the home once every link is followed, or nothing is written. A server found silent is given an address where
// nothing listens, so apt says at once that it did not come, and its lists stand; apt then tries again with no pause.
const refreshingFor = (seconds: number): string =>
    [
        'umask 077; export LC_ALL=C',
        '[ -n "$HOME" ] || { echo "E: this user has no home"; exit 1; }',
        `d="$HOME/.cache/${leaf}/apt"`,
        'case "$(realpath -m "$d")" in "$(realpath "$HOME")"/*) ;; *) echo "E: $d leads out of the home by a link: remove the link, then plan again"; exit 1 ;; esac',
        'mkdir -p "$d/lists/partial" "$d/cache/archives/partial" 2>/dev/null',
        '[ -e "$d" ] || { echo "E: $d cannot be made"; exit 1; }',
        `[ "$(stat -c '%F %u %a' "$d" 2>/dev/null)" = "directory $(id -u) 700" ] || { echo "E: $d is not a folder of this user alone: remove it, then plan again"; exit 1; }`,
        ': >>"$d/lock" && : >>"$d/seen" && : >>"$d/silent" || { echo "E: $d cannot be written"; exit 1; }',
        'exec 9<"$d/lock"',
        'if flock -n 9; then',
        'rm -f "$d/exit" "$d/progress" "$d/said"',
        `awk -v now="$(date +%s)" '$1 > now - ${String(seconds)}' "$d/silent" >"$d/silent.new" && mv "$d/silent.new" "$d/silent"`,
        `over=$(awk 'NR == 1 { print "-oAcquire::Retries::Delay=false" } { print "-oAcquire::" $2 "::Proxy::" $3 "=http://${nowhere}" }' "$d/silent")`,
        `setsid sh -c 'cd "$1" && timeout -k 10 1800 apt-get -q -o APT::Status-Fd=3 -o Dir::State::Lists=./lists -o Dir::Cache=./cache $4 update 3>progress; e=$?; now=$(date +%s); awk -v now="$now" "$2" said seen >seen.new && mv seen.new seen; awk -v now="$now" "$3" silent said >silent.new && mv silent.new silent; echo "$e" >exit' sh "$d" '${answered}' '${silent}' "$over" </dev/null >"$d/said" 2>&1 &`,
        'fi',
        'exec 9<&- 8<"$d/lock"',
        `flock -s -w 15 8 || { echo "$d"; grep -Eq '^(Hit|Get):' "$d/said" && tail -n 1 "$d/progress"; exit ${String(goesOn)}; }`,
        '[ -s "$d/exit" ] || { echo "E: the refresh in $d did not say how it ended: it was killed, its folder was emptied or its disk is full"; exit 1; }',
        'echo "$d"',
        'cat "$d/said"',
        `awk -v now="$(date +%s)" '{ at = $1; sub(/^[^ ]* /, ""); print "Seen:" (now - at) " " $0 }' "$d/seen"`,
        'exit "$(cat "$d/exit")"',
    ].join('\n');

export const refreshing = refreshingFor(passedOver.kept);

// value: the same refresh, that asks again each server found silent more than a minute ago.
export const refreshingAnew = refreshingFor(passedOver.anew);

// invariant: a read that has to answer in time says that the lists are still coming, and how far apt says it is; an act
// waits for them. A machine the first command of a plan cannot reach is said as the run refused it (a stopped machine,
// `machine.not-running`), never as a step.
async function refreshed(context: Context, machine: Machine, script: string): Promise<Ran> {
    for (;;) {
        const ran = await machine.run(context, '/bin/sh', '-c', script);
        if (ran.exit !== goesOn) {
            return ran;
        }
        const why = listDownloading.of(`${machine.name()}${progressOf(ran.output)}`);
        if (unfinished(context, why)) {
            throw why;
        }
    }
}

// value: the folder of the lists, refreshed now, and what a plan says of its old lists.
type Made = { readonly at: string; readonly aged: string };

// value: who asks for the lists: the machine, the plugin a refusal names, and the refresh it wants.
type Asked = { readonly machine: Machine; readonly plugin: string; readonly script: string };

async function made(context: Context, { machine, plugin, script }: Asked): Promise<Made> {
    const ran = await refreshed(context, machine, script);
    const said = ran.output.split('\n');
    const at = said[0] ?? '';
    const why = unrefreshed(ran.exit, said);
    if (why !== '' || !temporary.test(at) || at.split('/').includes('..')) {
        const told = why === '' ? 'the machine did not say where it is' : why;
        throw stepFailed.of(`${plugin}: apt's archive could not be read as the user: ${told}`);
    }
    return { aged: agedOf(said, machine.name()), at };
}

// value: the lists of one plan, refreshed at the first question it asks apt.
function refreshedOnce(machine: Machine, script: string): Archive {
    let folder: Promise<Made> | undefined;
    let told = false;
    return {
        aged: async () => {
            const read = await folder;
            const first = !told;
            told = true;
            return first ? (read?.aged ?? '') : '';
        },
        options: async (asking, plugin) => {
            folder ??= made(asking, { machine, plugin, script });
            const { at } = await folder;
            return optionsOf(at);
        },
    };
}

// value: the lists the keys of a plan share, kept with what else they read of the machine.
function sharedLists(context: Context, machine: Machine, script: string): Archive {
    const reads = readsOf(context, machine);
    if (reads.lists !== undefined) {
        return reads.lists;
    }
    reads.lists = refreshedOnce(machine, script);
    return reads.lists;
}

// invariant: a plan that asks apt nothing refreshes nothing, and the keys of one file share one refresh.
export async function reading<T>(
    context: Context,
    machine: Machine,
    read: (lists: Archive) => Promise<T>,
    script: string = refreshing,
): Promise<T> {
    return await read(
        sharedOf(context) === undefined
            ? refreshedOnce(machine, script)
            : sharedLists(context, machine, script),
    );
}
