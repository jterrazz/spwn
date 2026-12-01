import { said, unproven } from '../../program.ts';
import type { Model } from '../../program.ts';

// value: `nproc`, the count of processors the state reports. A state that reports none is unproven. It reads nothing
// of a machine.

export function model(): Model {
    return {
        claims: [
            {
                answer: (state) => [
                    state.hardware.processors < 1
                        ? unproven
                        : said({ stdout: `${state.hardware.processors}\n` }),
                    state,
                ],
                shape: '',
            },
        ],
        program: 'nproc',
    };
}
