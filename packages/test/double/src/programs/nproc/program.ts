import { defineModel } from '../../define.ts';
import { refused, said } from '../../program.ts';

export const program = defineModel({
    scenarios: [
        {
            respond: (state) => [
                state.hardware.processors < 1
                    ? refused
                    : said({ stdout: `${state.hardware.processors}\n` }),
                state,
            ],
            shape: '',
        },
    ],
    description:
        '`nproc`, the count of processors the state reports. A state that reports none is refused. It reads nothing of a machine.',
    program: 'nproc',
});
