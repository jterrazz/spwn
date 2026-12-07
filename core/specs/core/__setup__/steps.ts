import type { Laid } from './laid.ts';
import type { Fleet } from './machines.ts';
import type { Guests } from './tart.ts';

// value: the machines most proofs run over: `dev` running and `lab` stopped, each a guest Spwn made.
export const devAndLab: readonly Laid[] = [
    { name: 'dev', running: true },
    { name: 'lab', running: false },
];

// value: the words a guest's own shell is asked to run a command from the home of its user with, as a setting's step
// runs (plan amendment 203 (b)), named by its absolute path (plan amendment 204).
const fromHome = [
    '/bin/sh',
    '-c',
    'h=$HOME; [ -n "$h" ] && [ -d "$h" ] && cd -- "$h" || exit 70; exec "$@"',
    'sh',
];

function homeless(command: readonly string[]): readonly string[] {
    return fromHome.every((word, at) => command[at] === word)
        ? command.slice(fromHome.length)
        : command;
}

// value: guests whose `motd` says its word of welcome, as the oracle's machines answer it, asked bare or from the home
// through the guest's shell; any other command is one the guest does not have.
export const welcoming: Guests = {
    answers: (_name, command) =>
        homeless(command).join(' ') === 'motd'
            ? { errors: '', exit: 0, output: 'welcome\n' }
            : undefined,
};

// value: a command told, and what it ended on, wrote and refused.
export type Step = readonly [args: readonly string[], exit: number, stdout: string, stderr: string];

// value: each step told in its order, with what it answered.
export async function told(on: Fleet, steps: readonly Step[]): Promise<readonly Step[]> {
    const said: Step[] = [];
    for (const [args] of steps) {
        said.push([args, ...(await on.run(...args))]);
    }
    return said;
}
