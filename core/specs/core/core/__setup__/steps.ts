import type { Laid } from '../../__setup__/laid.ts';
import type { Fleet } from '../../__setup__/machines.ts';
import type { Guests } from '../../__setup__/tart.ts';

// value: the machines most proofs run over: `dev` running and `lab` stopped, each a guest Spwn made.
export const devAndLab: readonly Laid[] = [
    { name: 'dev', running: true },
    { name: 'lab', running: false },
];

// value: guests whose `motd` says its word of welcome, as the oracle's machines answer it; any other command is one
// the guest does not have.
export const welcoming: Guests = {
    answers: (_name, command) =>
        command.join(' ') === 'motd' ? { errors: '', exit: 0, output: 'welcome\n' } : undefined,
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
