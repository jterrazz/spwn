import { defineProgram } from '../../define.ts';
import { said, unproven } from '../../program.ts';

// value: `nproc`, the count of processors the state reports. A state that reports none is unproven. It reads nothing
// of a machine.

export const program = defineProgram({
    claims: [
        {
            respond: (state) => [
                state.hardware.processors < 1
                    ? unproven
                    : said({ stdout: `${state.hardware.processors}\n` }),
                state,
            ],
            shape: '',
        },
    ],
    program: 'nproc',
});
