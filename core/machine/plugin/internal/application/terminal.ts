import { witnessOf } from '../../../../engine/host/told.ts';
import { compares } from '../../../../extension/filed.ts';
import { thisMac } from '../../../../extension/machine.ts';
import type { Machine } from '../../../../extension/machine.ts';
import { program } from '../../../../kernel/configuration/place.ts';
import { isWithheld } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import type { Planned } from './planning.ts';
import { probed } from './system.ts';
import type { Waiting } from './system.ts';

// value: the managers whose commands are in `~/.local/bin`, where a terminal may not look, and the plugin that has zsh
// look there.
const homed = new Set(['bun', 'mise', 'uv']);
const folder = '.local/bin';
const zsh = '@spwn/zsh';
const missed = `%% not looked in ${folder}`;

// value: what zsh prints once it read its files, when the folder is not on its path.
const asked = `case ":$PATH:" in *":$HOME/${folder}:"*|*":$HOME/${folder}/:"*) ;; *) printf "\\n%s\\n" "${missed}" ;; esac`;

// invariant: a file of the person's zsh can ask something, never end, or start a program: the shell has no input, a
// session of its own and so no terminal, and it ends with every program of that session's first group, at the limit or
// once it answered. macOS and Ubuntu both ship perl, which alone can do so on both.
const watching = [
    'use POSIX ();',
    'my $limit = shift;',
    'my $shell = fork;',
    'exit 1 if !defined $shell;',
    'if (!$shell) { POSIX::setsid(); exec @ARGV; exit 127; }',
    '$SIG{$_} = sub { kill 9, -$shell } for qw(ALRM HUP INT TERM);',
    'alarm $limit;',
    '1 while waitpid($shell, 0) != $shell;',
    'my $failed = $?;',
    'kill 9, -$shell;',
    'exit($failed ? 1 : 0);',
].join(' ');

// value: how long the shell is given, in seconds, under the time of a probe.
export const limit = 5;

// invariant: `$s` is asked as a terminal opens it, login and interactive, and is given none of the folders Spwn adds.
export function opening(seconds: number, words: string = asked): string {
    return `exec /usr/bin/env -i HOME="$HOME" USER="$u" LOGNAME="$u" SHELL="$s" TERM=dumb PATH=/usr/bin:/bin:/usr/sbin:/sbin /usr/bin/perl -e '${watching}' ${String(seconds)} "$s" -lic '${words}' </dev/null 2>/dev/null`;
}

// value: the account's own shell, in the shell's `s`, from the system and not from what started Spwn.
export const account = [
    'u=$(/usr/bin/id -un)',
    's=$(/usr/bin/dscl . -read "/Users/$u" UserShell 2>/dev/null) || s=$(/usr/bin/getent passwd "$u" 2>/dev/null)',
    `s=\${s##*[: ]}`,
].join('\n');

// value: what is asked of the account's own shell; any other than zsh is asked nothing.
export const looking = [
    account,
    'case "$s" in */zsh) ;; *) exit 0 ;; esac',
    opening(limit),
].join('\n');

type Given = {
    readonly planned: Pick<Planned, 'acts' | 'provides' | 'records'>;
    // value: every plugin the plan or another key of its file brings.
    readonly names: readonly string[];
    readonly wait: Waiting;
};

function wayOf(records: readonly Install[], plugin: string): string {
    return records.find((record) => record.plugin === plugin)?.way ?? '';
}

function wayOut(machine: string, command: string): string {
    const run =
        machine === thisMac
            ? `run ~/${folder}/${command}`
            : `run ${command} with \`${program} machines exec ${machine} -- ${command}\``;
    return `Your terminal does not look in ~/${folder} yet. Add ${zsh}, or ${run}.`;
}

// value: the first command a plan puts where a terminal may not look.
function firstIn({ acts, provides, records }: Given['planned']): string | undefined {
    return acts
        .filter(({ plugin }) => homed.has(wayOf(records, plugin)))
        .flatMap(({ plugin }) => provides?.get(plugin) ?? [])
        .at(0);
}

// invariant: a command that installs and that a terminal does not find is said with its way out, in the plan and in its
// answer. The shell is asked once, by day, within the time of a probe; one that does not answer says nothing.
export async function unlooked(
    context: Context,
    machine: Machine,
    given: Given,
): Promise<readonly string[]> {
    const command = firstIn(given.planned);
    const quiet = compares(context) || isWithheld(context) || given.names.includes(zsh);
    if (command === undefined || quiet) {
        return [];
    }
    const ran = await probed(context, machine, ['/bin/sh', '-c', looking], given.wait).catch(
        () => undefined,
    );
    if (ran?.exit !== 0 || !ran.output.split('\n').includes(missed)) {
        return [];
    }
    const says = wayOut(machine.name(), command);
    witnessOf(context)?.unlooked(says);
    return [says];
}
