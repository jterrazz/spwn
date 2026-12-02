import { defineProgram, states } from '@spwn/test/double';

import { rung } from '../rung.ts';

export const bell = defineProgram({
    scenarios: [
        {
            answer: ({ state, words }) => {
                const bells = state(rung);
                const name = words.name ?? '';
                bells.write({ bells: [...bells.read().bells, name] });
                return { stdout: `${state(states.clock).read().moment} ${name}\n` };
            },
            shape: 'ring <name>',
        },
        {
            answer: ({ state }) => ({
                stdout: state(rung)
                    .read()
                    .bells.map((name) => `${name}\n`)
                    .join(''),
            }),
            shape: 'rung',
        },
    ],
    description:
        "A program no system has, as an extension declares one in its own folder: `bell ring <name>` rings a bell and says the moment of the machine's clock and its name, and `bell rung` says every bell rung, one a line, in order.",
    path: { 'ubuntu-24.04': '/usr/local/bin/bell' },
    program: 'bell',
    states: [rung, states.clock],
});
