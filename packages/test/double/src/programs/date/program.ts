import { defineModel } from '../../define.ts';
import type { Invocation } from '../../define.ts';
import type { Answer } from '../../program.ts';
import { clock } from '../../states.ts';

function told(run: Invocation, stdout: string): Partial<Answer> {
    return run.state(clock).read().moment === '' ? { refused: true } : { stdout };
}

export const program = defineModel({
    scenarios: [
        {
            answer: (run) => told(run, `${run.state(clock).read().moment}\n`),
            shape: '-u +%Y-%m-%dT%H:%M:%SZ',
        },
        { answer: (run) => told(run, '+0000\n'), shape: '+%z' },
    ],
    description:
        "`date`, on both systems: `-u` in ISO 8601 to the second, the moment the machine's clock says, in UTC; and `+%z`, the offset of its time zone from UTC, which every ground holds at UTC, so `+0000`. A state whose clock says no moment is refused. It reads nothing of a machine.",
    program: 'date',
    states: [clock],
});
