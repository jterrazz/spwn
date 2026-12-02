import { defineModel } from '../../define.ts';
import { said, unproven } from '../../program.ts';

export const program = defineModel({
    claims: [
        {
            respond: (state) => [
                state.uid < 1 ? unproven : said({ stdout: `${state.uid}\n` }),
                state,
            ],
            shape: '-u',
        },
    ],
    description:
        "`id -u`, on both systems: the number of the machine's user. A state that names none is unproven. It reads nothing of a machine.",
    program: 'id',
});
