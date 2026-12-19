import { defineModel } from '../../define.ts';
import { said } from '../../program.ts';

export const program = defineModel({
    scenarios: [
        { respond: (state) => [said({ stdout: `${state.home}\n` }), state], shape: 'HOME' },
    ],
    description:
        '`printenv HOME`, the home of the user as a command run on the machine is handed it, wherever that command starts. It reads nothing of a machine it writes.',
    program: 'printenv',
});
