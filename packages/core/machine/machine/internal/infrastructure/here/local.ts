import { noProgram } from '../../../../../engine/system/contract/errors.ts';
import { feedingOf } from '../../../../../engine/system/contract/feeding.ts';
import type { Runner } from '../../../../../engine/system/contract/local.ts';
import { untexted } from '../../../../../engine/system/contract/printed.ts';
import { thisMac } from '../../../../../extension/machine.ts';
import { hearerOf } from '../../../../../kernel/call/hearing.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { counted } from '../../../../../kernel/confirmation/counting.ts';
import { FailureError } from '../../../../../kernel/failure/failure.ts';
import { hold, mostInput } from '../../../../../kernel/secret/value.ts';
import type { Value } from '../../../../../kernel/secret/value.ts';
import { noInput } from '../../../../hypervisor/contract/modes.ts';
import type { Ran } from '../../../contract/documents.ts';
import { badCommand } from '../../../contract/modes.ts';
import type { Running } from '../../application/gateway/host.ts';

// value: the folders a program of This Mac is found in, fixed and never read from the environment: the owner's package
// managers first, Homebrew's on Apple silicon then on Intel, then the system's own. Every command of This Mac runs as
// the owner through them, after the two folders of his home (`foldersOf`), never under root; a root step keeps the
// system's folders alone.
export const ownersFolders = '/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin';

// value: the folders of the home the official install scripts put a program in, the ones Spwn's own plugins run: mise,
// Claude Code and uv in `.local/bin`, Bun in `.bun/bin`, as a guest's folders hold them.
const homeFolders = ['.local/bin', '.bun/bin'];

// invariant: a program of This Mac is found in the home's two folders first, then the owner's fixed ones, so what a
// plugin of Spwn just installed there is on the machine for the next step and the next plan (L2-mac, BUG 2): mise
// right after `@spwn/mise`, Bun, Claude Code. The home is the one the composition root hands, never read from the
// environment; a home that is no absolute path, or that holds the `:` a PATH is cut at, adds no folder.
export function foldersOf(home: string): string {
    if (!home.startsWith('/') || home.includes(':')) {
        return ownersFolders;
    }
    const base = home.replace(/\/+$/u, '');
    return [...homeFolders.map((folder) => `${base}/${folder}`), ownersFolders].join(':');
}

// value: what a run of the owner's `npm` is handed beside its PATH and HOME: its update notifier off, so that a read of
// Spwn never writes npm's own stamp in the home.
const npmQuiet = 'NPM_CONFIG_UPDATE_NOTIFIER=false';

// value: how a program none of those folders holds ends on This Mac: as a shell on a machine says it, status 127.
const unfound = 127;

// value: the folders a program of a guest is found in, fixed and never read from the guest's environment, as This Mac's
// are: the user's own and the ones Spwn's plugins install into first, then the package managers, then the system's.
// `tart exec` hands a command the PATH of the guest's agent, which holds none of the user's own.
const installed =
    '$HOME/.local/bin:$HOME/.bun/bin:/opt/homebrew/bin:/home/linuxbrew/.linuxbrew/bin';
const systems = '/usr/local/bin:/usr/bin:/bin:/usr/local/sbin:/usr/sbin:/sbin:/snap/bin';

// value: the words a guest's shell runs a command under once its PATH is said, and how an absent one ends.
function found(path: string, unfoundEnds: string): string {
    return `${path}; export PATH; command -v "$0" >/dev/null 2>&1 || ${unfoundEnds};`;
}
const guestShell = `${found(`PATH="${installed}:${systems}"`, `exit ${String(unfound)}`)} exec "$0" "$@"`;

// invariant: a command a person runs in a machine themselves is theirs, so the PATH their login gave is kept whole,
// where their terminal has it: after the folders Spwn and Homebrew install into, which a login shell puts in front of
// what `~/.zshenv` set, and before the system's. The sshd of a Mac names no `/usr/local/bin`, which a terminal has first.
const kept = `case ":$PATH:" in *:/usr/local/bin:*) ;; *) PATH="/usr/local/bin\${PATH:+:$PATH}" ;; esac; PATH="${installed}:$PATH:${systems}"`;

// value: the words such a command runs under, which say that no folder holds it.
const says = String.raw`printf '%s: command not found in this machine\n' "$0" >&2`;
const askedFolders = found(kept, `{ ${says}; exit ${String(unfound)}; }`);
const askedShell = `${askedFolders} exec "$0" "$@"`;

// value: the words of a program a person answers at their terminal. The shell stays beside it, so 255, which ssh says
// for itself when it reaches no machine or loses it, is never the program's: its own 255 is said 254, and one
// interrupted at its terminal ends 130 as at any.
const seatedShell = `${askedFolders} trap : INT QUIT; "$0" "$@"; ended=$?; [ "$ended" -ne 255 ] || ended=254; exit "$ended"`;

// value: what a guest's shell says, and the status it ends with, when no input reached a command that is handed one.
const unfed = 'spwn: no input reached this command, so it did not run';
const unfedExit = 125;

// value: the line sent before an input, by which the guest's shell knows that the way to it carries one.
const opening = 'spwn-input';

// invariant: a command handed an input runs only once the guest's shell read the line that opens it, a byte at a time as
// a shell reads a pipe, so what follows is the command's own, whole. A guest whose agent drops its input is thereby
// refused before the command runs, never run without it.
const fedShell = `IFS= read -r spwn && [ "$spwn" = ${opening} ] || { echo '${unfed}' >&2; exit ${String(unfedExit)}; }; ${guestShell}`;

// value: the input as the guest's shell reads it, its opening line first.
function opened(input: Value): Value {
    return hold(
        input.toString(),
        Buffer.concat([Buffer.from(`${opening}\n`), input.reveal() ?? new Uint8Array()]),
    );
}

// invariant: a command of a guest is run one way: as it is, asked by a person, handed a private input, or answered by a
// person at their terminal. One name says it, so none is both: a terminal and an input would share the one standard input.
const shells = {
    asked: askedShell,
    fed: fedShell,
    plain: guestShell,
    seated: seatedShell,
} as const;

// invariant: a command of a guest is its program and its words, handed whole as the arguments of the guest's `/bin/sh`
// and never spliced into its words, so no word of it is read by the shell; `tart exec` ends an absent program 125 with
// nothing said, which a page would read as a failed run, so the shell says 127 itself.
export function inGuest(
    command: readonly string[],
    way: keyof typeof shells = 'plain',
): readonly string[] {
    return ['/bin/sh', '-c', shells[way], ...command];
}

// value: what a fleet is asked of a machine by its name: whether it has it, and a command run on it.
export type Reached = {
    readonly find: (context: Context, name: string) => Promise<string>;
    readonly run: Running;
};

// invariant: an input past what a command is handed is refused before anything runs.
function held(name: string, input: undefined | Value): void {
    if ((input?.size() ?? 0) > mostInput) {
        throw noInput.of(`${name}: past the ${String(mostInput)} bytes a command is handed`);
    }
}

// invariant: a guest that took no input refuses the command by its cause, and the input is never handed in another way.
async function inside(
    running: Running,
    context: Context,
    name: string,
    { command, input }: { readonly command: readonly string[]; readonly input: undefined | Value },
): Promise<Ran> {
    if (input === undefined) {
        return await running(context, name, inGuest(command));
    }
    const ran = await running(context, name, inGuest(command, 'fed'), opened(input));
    if (ran.exit === unfedExit && (ran.errors ?? '').includes(unfed)) {
        throw noInput.of(name);
    }
    return ran;
}

// invariant: on a Mac, This Mac is a machine of the fleet whatever runs the others, marked or not: it is always found,
// and a command on it is its program and its words run through the system's door as they were given, never through
// `ssh` nor a shell, with the home's two folders then the owner's fixed folders as its PATH (`foldersOf`) and the home
// as its HOME, `npm` its notifier off; a command of no words, to This Mac or a guest, is refused before anything runs,
// and a program those folders do not hold ends 127 with nothing said, as a login's shell ends it on any other machine,
// so a page reads it as not installed alike. Any other machine is the fleet's, its command run under the guest's own
// shell with the guest's fixed folders (`inGuest`). Off a Mac, the fleet is handed as it is. Every command is counted
// for the call that runs it (`counted`).
export function beside(
    here: {
        readonly home: { readonly path: string };
        readonly mac?: boolean;
        readonly system: { readonly programs: Runner };
    },
    fleet: Reached,
): Reached {
    if (here.mac !== true) {
        return counted(fleet);
    }
    const { find: located, run: running } = fleet;
    return counted({
        find: async (context, name) => (name === thisMac ? thisMac : await located(context, name)),
        run: async (context, name, command, input) => {
            const [program, ...args] = command;
            if (program === undefined || program === '') {
                throw badCommand.of(name);
            }
            held(name, input);
            if (name !== thisMac) {
                return await inside(running, context, name, { command, input });
            }
            const overheard = hearerOf(context);
            try {
                const ran = await here.system.programs.run(context, {
                    args,
                    bytes: true,
                    env: [
                        `PATH=${foldersOf(here.home.path)}`,
                        `HOME=${here.home.path}`,
                        ...(program === 'npm' ? [npmQuiet] : []),
                    ],
                    ...(overheard === undefined ? {} : { overheard }),
                    ...feedingOf(overheard, input),
                    program,
                });
                return {
                    exit: ran.exit,
                    output: ran.output,
                    ...(ran.errors ? { errors: ran.errors } : {}),
                    ...untexted(ran),
                };
            } catch (error) {
                if (error instanceof FailureError && error.mode.code === noProgram.code) {
                    return { exit: unfound, output: '' };
                }
                throw error;
            }
        },
    });
}
