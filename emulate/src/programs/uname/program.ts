import { defineModel } from '../../define.ts';
import { said, unproven } from '../../program.ts';

export const program = defineModel({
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
    description:
        '`uname -s`, the name of the kernel the state reports, as each kernel says it: `Linux`, `Darwin`. A state that reports none is unproven. It reads nothing of a machine.',
    program: 'uname',
});
