import { defineModel } from '../../define.ts';
import { said, unproven } from '../../program.ts';
import type { Respond } from '../../program.ts';

const now: Respond = (state) => [
    state.moment === '' ? unproven : said({ stdout: `${state.moment}\n` }),
    state,
];

const offset: Respond = (state) => [
    state.moment === '' ? unproven : said({ stdout: '+0000\n' }),
    state,
];

export const program = defineModel({
    claims: [
        { respond: now, shape: '-u +%Y-%m-%dT%H:%M:%SZ' },
        { respond: offset, shape: '+%z' },
    ],
    description:
        "`date`, on both systems: `-u` in ISO 8601 to the second, the moment the machine's clock says, in UTC; and `+%z`, the offset of its time zone from UTC, which every ground holds at UTC, so `+0000`. A state whose clock says no moment is unproven. It reads nothing of a machine.",
    program: 'date',
});
