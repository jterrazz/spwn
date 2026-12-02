import { join } from 'node:path';

import { defineProgram, slices } from '@spwn/specs/systems';

import { rung } from '../rung.ts';

export const bell = defineProgram({
    claims: [
        {
            answer: ({ slice, words }) => {
                const bells = slice(rung);
                const name = words.name ?? '';
                bells.write({ bells: [...bells.read().bells, name] });
                return { stdout: `${slice(slices.clock).read().moment} ${name}\n` };
            },
            shape: 'ring <name>',
        },
        {
            answer: ({ slice }) => ({
                stdout: slice(rung)
                    .read()
                    .bells.map((name) => `${name}\n`)
                    .join(''),
            }),
            shape: 'rung',
        },
    ],
    description:
        "A program no system has, as an extension declares one in its own folder: `bell ring <name>` rings a bell and says the moment of the machine's clock and its name, and `bell rung` says every bell rung, one a line, in order.",
    ledgers: join(import.meta.dir, '..', '..', '..', 'programs'),
    path: { 'ubuntu-24.04': '/usr/local/bin/bell' },
    program: 'bell',
    slices: [rung, slices.clock],
});
