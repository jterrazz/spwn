import { describe, expect, test } from 'vitest';

import { engineFleet } from '../fleet.ts';
import { clock, heard, holding, line } from './bench.ts';

const shown = { name: '@spwn/web', kind: 'machinefile', names: ['@spwn/job-base'], text: 'x' };
const start = { waits: ['claude'], sample: 'Puts three tickets in order.' };
const skills = [{ name: 'triage', summary: 'Sort a ticket.' }];

function told(answer: unknown) {
    const engine = holding();
    const fleet = engineFleet({ timer: clock(), transport: engine.transport });
    const reads = fleet.about && heard(fleet.about('@spwn/web'));
    engine.of('library.show')[0]?.tell(line({ answer }));
    return { asked: engine.of('library.show').map((one) => one.input), read: reads?.at(-1) };
}

describe('about', () => {
    test('reads how a job starts and what it can do', () => {
        // Given - an engine that serves both
        const { asked, read } = told({ ...shown, start, skills });

        // Then - each as it was written
        expect(asked).toStrictEqual([{ name: '@spwn/web' }]);
        expect(read).toMatchObject({
            value: { names: ['@spwn/job-base'], sample: start.sample, waits: ['claude'], skills },
        });
    });

    test('an engine that serves neither says neither', () => {
        // Given - an answer that says neither sample nor waits
        const { read } = told(shown);

        // Then - nothing is filled in
        expect(read).toMatchObject({ value: { names: ['@spwn/job-base'], waits: [], skills: [] } });
        expect(read).not.toHaveProperty('value.sample');
    });
});
