import { defineModel } from '../../define.ts';
import type { Invocation } from '../../define.ts';
import type { Answer } from '../../program.ts';
import { clock } from '../../slices.ts';

function told(run: Invocation, stdout: string): Partial<Answer> {
    return run.slice(clock).read().moment === '' ? { unproven: true } : { stdout };
}

export const program = defineModel({
    claims: [
        {
            answer: (run) => told(run, `${run.slice(clock).read().moment}\n`),
            shape: '-u +%Y-%m-%dT%H:%M:%SZ',
        },
        { answer: (run) => told(run, '+0000\n'), shape: '+%z' },
    ],
    description:
        "`date`, on both systems: `-u` in ISO 8601 to the second, the moment the machine's clock says, in UTC; and `+%z`, the offset of its time zone from UTC, which every ground holds at UTC, so `+0000`. A state whose clock says no moment is unproven. It reads nothing of a machine.",
    program: 'date',
    slices: [clock],
});
