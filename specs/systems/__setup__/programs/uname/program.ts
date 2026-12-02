import { defineProgram } from '../../define.ts';
import { said, unproven } from '../../program.ts';

// value: `uname -s`, the name of the kernel the state reports, as each kernel says it: `Linux`, `Darwin`. A state that
// reports none is unproven. It reads nothing of a machine.

export const program = defineProgram({
    claims: [
        {
            respond: (state) => [
                state.hardware.kernel === ''
                    ? unproven
                    : said({ stdout: `${state.hardware.kernel}\n` }),
                state,
            ],
            shape: '-s',
        },
    ],
    program: 'uname',
});
