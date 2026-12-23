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

// value: the folder each manager puts its commands in, of those a terminal may not look in, and the plugin that has zsh
// look in both.
const folders = new Map([
    ['bun', '.bun/bin'],
    ['mise', '.local/bin'],
    ['uv', '.local/bin'],
]);
const zsh = '@spwn/zsh';
const missed = '%% not looked in ';

// value: what zsh prints once it read its files: each of the folders that is not on its path.
const asked = `for d in .local/bin .bun/bin; do case ":$PATH:" in *":$HOME/$d:"*|*":$HOME/$d/:"*) ;; *) printf "\\n%s%s\\n" "${missed}" "$d" ;; esac; done`;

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
const limit = 5;

// invariant: `$s` is asked as a terminal opens it, login and interactive, and is given none of the folders Spwn adds.
export function opening(seconds: number): string {
    return `exec /usr/bin/env -i HOME="$HOME" USER="$u" LOGNAME="$u" SHELL="$s" TERM=dumb PATH=/usr/bin:/bin:/usr/sbin:/sbin /usr/bin/perl -e '${watching}' ${String(seconds)} "$s" -lic '${asked}' </dev/null 2>/dev/null`;
}

// value: the account's own shell, from the system and not from what started Spwn; any other than zsh is asked nothing.
export const looking = [
    'u=$(/usr/bin/id -un)',
    's=$(/usr/bin/dscl . -read "/Users/$u" UserShell 2>/dev/null) || s=$(/usr/bin/getent passwd "$u" 2>/dev/null)',
    `s=\${s##*[: ]}`,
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

function wayOut(machine: string, folder: string, command: string): string {
    const run =
        machine === thisMac
            ? `run ~/${folder}/${command}`
            : `run ${command} with \`${program} machines exec ${machine} -- ${command}\``;
    return `Your terminal does not look in ~/${folder} yet. Add ${zsh}, or ${run}.`;
}

// value: the first command each folder a terminal may not look in gets from a plan.
function firstIn({ acts, provides, records }: Given['planned']): ReadonlyMap<string, string> {
    const commands = new Map<string, string>();
    for (const { plugin } of acts) {
        const folder = folders.get(wayOf(records, plugin));
        const [command] = provides?.get(plugin) ?? [];
        if (folder !== undefined && command !== undefined && !commands.has(folder)) {
            commands.set(folder, command);
        }
    }
    return commands;
}

// invariant: a command that installs and that a terminal does not find is said with its way out, in the plan and in its
// answer. The shell is asked once, by day, within the time of a probe; one that does not answer says nothing.
export async function unlooked(
    context: Context,
    machine: Machine,
    given: Given,
): Promise<readonly string[]> {
    const commands = firstIn(given.planned);
    const quiet = compares(context) || isWithheld(context) || given.names.includes(zsh);
    if (commands.size === 0 || quiet) {
        return [];
    }
    const ran = await probed(context, machine, ['/bin/sh', '-c', looking], given.wait).catch(
        () => undefined,
    );
    const lines = ran?.exit === 0 ? ran.output.split('\n') : [];
    const says = [...commands]
        .filter(([folder]) => lines.includes(`${missed}${folder}`))
        .map(([folder, command]) => wayOut(machine.name(), folder, command));
    for (const one of says) {
        witnessOf(context)?.unlooked(one);
    }
    return says;
}
