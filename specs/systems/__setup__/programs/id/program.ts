import { defineProgram } from '../../define.ts';
import { said, unproven } from '../../program.ts';

// value: `id -u`, on both systems: the number of the machine's user. A state that names none is unproven. It reads
// nothing of a machine.

export const program = defineProgram({
    claims: [
        {
            respond: (state) => [
                state.uid < 1 ? unproven : said({ stdout: `${state.uid}\n` }),
                state,
            ],
            shape: '-u',
        },
    ],
    program: 'id',
});
