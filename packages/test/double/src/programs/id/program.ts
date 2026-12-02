import { defineModel } from '../../define.ts';
import { refused, said } from '../../program.ts';

export const program = defineModel({
    scenarios: [
        {
            respond: (state) => [
                state.uid < 1 ? refused : said({ stdout: `${state.uid}\n` }),
                state,
            ],
            shape: '-u',
        },
    ],
    description:
        "`id -u`, on both systems: the number of the machine's user. A state that names none is refused. It reads nothing of a machine.",
    program: 'id',
});
