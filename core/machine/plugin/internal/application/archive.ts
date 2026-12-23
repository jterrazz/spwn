import type { Machine, Ran } from '../../../../extension/machine.ts';
import { leaf } from '../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { unfinished } from '../../../../kernel/confirmation/counting.ts';
import { sharedOf } from '../../../../kernel/confirmation/sharing.ts';
import { listDownloading, stepFailed } from '../../contract/modes.ts';
import { ownPath } from '../domain/pathed.ts';
import { kept, progressOf, staleOf, unrefreshed } from '../domain/unrefreshed.ts';
import { readsOf } from './reads.ts';
import { addressed, hearing, passed, silent, skipping, trusted } from './silence.ts';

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

// value: apt's archive as one plan reads it: `stale` is what the plan says, once, of the sources it did not ask and
// of the lists that are old because their source did not answer, nothing when there is nothing to say.
export type Archive = Lists & { readonly stale: () => Promise<readonly string[]> };

// value: the machine's own lists, as they stand: what a carry asks again once its refresh ran.
export const own: Lists = { options: async () => await Promise.resolve([]) };

// value: where the script says the lists are: absolute, of letters, digits, spaces and `._@+~-` alone, which apt reads as
// they are written.
const temporary = /^\/[\p{L}\p{N} ._/@+~-]+$/u;

// value: the folder of the user's own caches a plan reads apt's archive into.
export const listsFolder = `.cache/${leaf}/apt`;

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

// value: the servers found silent that a refresh passes over, by the seconds since: those of the hour for a plan. A person
// who asks for what is new (`plugins update`) has every one asked, so none: one silent in the last ten minutes is first
// heard for a few seconds (`hear`), any other as apt asks it. But the ask that comes for the answer of a refresh they
// just started, which ended between two asks, passes over what that refresh found.
const keeping = {
    anew: 'keep=0; hear=600; [ -z "$(find "$d/anew" -mmin -1 2>/dev/null)" ] || { keep=90; hear=0; }; rm -f "$d/anew"; : >"$d/anew"',
    kept: `keep=${String(kept)}; hear=0; rm -f "$d/anew"`,
} as const;

// value: the refresh itself, run in the folder: the servers to hear first, apt, then what each source and each server
// did. A server that connected and went quiet is heard once more, so one that never sends a byte is silent as a dead one
// is. Its programs come from the environment, since it is one word of the script below and holds no quote of its own.
const job = [
    'cd "$1" || exit',
    hearing,
    'hear again over; over=$(awk "$skipping" over)',
    'timeout -k 10 1800 apt-get -q -o APT::Status-Fd=3 -o Dir::State::Lists=./lists -o Dir::Cache=./cache $over update 3>progress; e=$?; now=$(date +%s)',
    'awk -v now="$now" "$answered" said seen >seen.new && mv seen.new seen',
    'awk -v now="$now" "$silent" over said >found; grep "^[0-9]" found >silent.new; grep "^?" found >again; hear again silent.new; mv silent.new silent; rm -f found again',
    '[ ! -e anew ] || touch anew; echo "$e" >exit',
].join('\n');

// value: what an ask does once the refresh it waited for ended: one for what is new that joined the refresh of a plan,
// which passed over a server, asks again.
const ending = {
    anew: `[ -e "$d/anew" ] || [ ! -s "$d/over" ] || { echo "$d"; exit ${String(goesOn)}; }; rm -f "$d/anew"`,
    kept: ':',
} as const;

// value: what refreshes the lists plans read, as the user, in one folder of the user's own caches kept between plans,
// which is the user's alone or is refused: one refresh at a time, joined by whoever asks, that outlives the read which
// started it and is killed after half an hour. It prints the folder, what apt said and how long ago each source last
// answered, and ends as apt did; or, 15 s later, how far apt is, and nothing of it while no source has answered.
// Refreshed again, apt fetches only what changed and resumes what was cut. It is started in the folder and names it
// from there, so one whose folder was emptied under it ends, and never writes into the one made after. The folder is
// below the home once every link is followed, or nothing is written. A server found silent is given an address where
// nothing listens, so apt says at once that it did not come, and its lists stand; apt then tries again with no pause.
const refreshingFor = (why: keyof typeof keeping): string =>
    [
        'umask 077; export LC_ALL=C',
        '[ -n "$HOME" ] || { echo "E: this user has no home"; exit 1; }',
        ownPath,
        `d="$HOME/${listsFolder}"`,
        'case "$(realpath -m "$d")" in "$(realpath "$HOME")"/*) ;; *) echo "E: $d leads out of the home by a link: remove the link, then plan again"; exit 1 ;; esac',
        'mkdir -p "$d/lists/partial" "$d/cache/archives/partial" 2>/dev/null',
        '[ -e "$d" ] || { echo "E: $d cannot be made"; exit 1; }',
        `[ "$(stat -c '%F %u %a' "$d" 2>/dev/null)" = "directory $(id -u) 700" ] || { echo "E: $d is not a folder of this user alone: remove it, then plan again"; exit 1; }`,
        ': >>"$d/lock" && : >>"$d/seen" && : >>"$d/silent" || { echo "E: $d cannot be written"; exit 1; }',
        'exec 9<"$d/lock"',
        'if flock -n 9; then',
        'rm -f "$d/exit" "$d/progress" "$d/said" "$d/over"',
        keeping[why],
        `awk -v now="$(date +%s)" -v keep="$keep" '${trusted}' "$d/silent" >"$d/over"`,
        `awk -v now="$(date +%s)" -v keep="$hear" '${trusted}' "$d/silent" >"$d/again"`,
        `export addressed='${addressed}' answered='${answered}' silent='${silent}' skipping='${skipping}' uri='$(REPO_URI)'`,
        `setsid sh -c '${job}' sh "$d" </dev/null >"$d/said" 2>&1 &`,
        'fi',
        'exec 9<&- 8<"$d/lock"',
        `flock -s -w 15 8 || { echo "$d"; grep -Eq '^(Hit|Get):' "$d/said" && tail -n 1 "$d/progress"; exit ${String(goesOn)}; }`,
        '[ -s "$d/exit" ] || { echo "E: the refresh in $d did not say how it ended: it was killed, its folder was emptied or its disk is full"; exit 1; }',
        ending[why],
        'echo "$d"',
        'cat "$d/said"',
        `awk -v now="$(date +%s)" '{ at = $1; sub(/^[^ ]* /, ""); print "Seen:" (now - at) " " $0 }' "$d/seen"`,
        `(cd "$d" && awk -v now="$(date +%s)" '${passed}' silent over)`,
        'exit "$(cat "$d/exit")"',
    ].join('\n');

export const refreshing = refreshingFor('kept');

// value: the same refresh, that passes over no server found silent before it was asked for.
export const refreshingAnew = refreshingFor('anew');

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
type Made = { readonly at: string; readonly stale: readonly string[] };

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
    return { at, stale: staleOf(said, machine.name()) };
}

// value: the lists of one plan, refreshed at the first question it asks apt.
function refreshedOnce(machine: Machine, script: string): Archive {
    let folder: Promise<Made> | undefined;
    let told = false;
    return {
        options: async (asking, plugin) => {
            folder ??= made(asking, { machine, plugin, script });
            const { at } = await folder;
            return optionsOf(at);
        },
        stale: async () => {
            const read = await folder;
            const first = !told;
            told = true;
            return first ? (read?.stale ?? []) : [];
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
