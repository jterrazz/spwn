import { noProgram } from '../../../../../engine/system/contract/errors.ts';
import type { Runner } from '../../../../../engine/system/contract/local.ts';
import { thisMac } from '../../../../../extension/machine.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { FailureError } from '../../../../../kernel/failure/failure.ts';
import type { Ran } from '../../../contract/documents.ts';
import { badCommand } from '../../../contract/modes.ts';

// value: the folders a program of This Mac is found in: the system's own, which root owns, never a folder its user may
// write nor a PATH read from the environment, as the git of the Library is found (plan amendment 106).
export const systemFolders = '/usr/bin:/bin:/usr/sbin:/sbin';

// value: how a program none of those folders holds ends on This Mac: as a shell on a machine says it, status 127.
const unfound = 127;

// value: what a fleet is asked of a machine by its name: whether it has it, and a command run on it.
export type Reached = {
    readonly find: (context: Context, name: string) => Promise<void>;
    readonly run: (context: Context, name: string, command: readonly string[]) => Promise<Ran>;
};

// invariant: on a Mac, This Mac is a machine of the fleet whatever runs the others, marked or not, as the oracle's
// `replaced.Local` held it: it is always found, and a command on it is its program and its words run through the
// system's door as they were given, never through `ssh` nor a shell, with the system's folders as its PATH and the home
// as its HOME; a command of no words is refused before anything runs, and a program those folders do not hold ends 127
// with nothing said, as a login's shell ends it on any other machine, so a page reads it as not installed alike. Any
// other machine is the fleet's. Off a Mac, the fleet is handed as it is.
export function beside(
    here: {
        readonly home: { readonly path: string };
        readonly mac?: boolean;
        readonly system: { readonly programs: Runner };
    },
    fleet: Reached,
): Reached {
    if (here.mac !== true) {
        return fleet;
    }
    const { find: located, run: running } = fleet;
    return {
        find: async (context, name) => {
            if (name !== thisMac) {
                await located(context, name);
            }
        },
        run: async (context, name, command) => {
            if (name !== thisMac) {
                return await running(context, name, command);
            }
            const [program, ...args] = command;
            if (program === undefined || program === '') {
                throw badCommand.of(name);
            }
            try {
                const ran = await here.system.programs.run(context, {
                    args,
                    env: [`PATH=${systemFolders}`, `HOME=${here.home.path}`],
                    program,
                });
                return { exit: ran.exit, output: ran.output };
            } catch (error) {
                if (error instanceof FailureError && error.mode.code === noProgram.code) {
                    return { exit: unfound, output: '' };
                }
                throw error;
            }
        },
    };
}
