import { defineProgram } from '../../define.ts';
import { said } from '../../program.ts';

// value: `printenv HOME`, the home of the user as a command run on the machine is handed it, wherever that command
// starts. It reads nothing of a machine it writes.

export const program = defineProgram({
    claims: [{ respond: (state) => [said({ stdout: `${state.home}\n` }), state], shape: 'HOME' }],
    program: 'printenv',
});
