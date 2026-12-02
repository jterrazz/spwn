import { defineModel } from '../../define.ts';
import { refused, said } from '../../program.ts';

export const program = defineModel({
    scenarios: [
        {
            respond: (state) => [
                state.hardware.kernel === ''
                    ? refused
                    : said({ stdout: `${state.hardware.kernel}\n` }),
                state,
            ],
            shape: '-s',
        },
    ],
    description:
        '`uname -s`, the name of the kernel the state reports, as each kernel says it: `Linux`, `Darwin`. A state that reports none is refused. It reads nothing of a machine.',
    program: 'uname',
});
