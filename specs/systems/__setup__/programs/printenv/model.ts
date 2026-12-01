import { said } from '../../program.ts';
import type { Model } from '../../program.ts';

// value: `printenv HOME`, the home of the user as a command run on the machine is handed it, wherever that command
// starts. It reads nothing of a machine it writes.

export function model(): Model {
    return {
        claims: [
            { answer: (state) => [said({ stdout: `${state.home}\n` }), state], shape: 'HOME' },
        ],
        program: 'printenv',
    };
}
