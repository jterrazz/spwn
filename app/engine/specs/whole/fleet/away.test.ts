import { renameSync } from 'node:fs';

import { endedWithin, homed, unmade } from '../__setup__/homes.ts';
import { cloned, openedOver, said, started } from './__setup__/fleet.ts';
import { answer, asked, done, refusal, subject } from './__setup__/repairs.ts';

afterAll(async () => {
    await unmade();
});

describe('away', () => {
    // invariant: a source whose folder is away refuses the files that name it, by its name, and no other: a file of
    // the store is planned as before.
    test('a source that cannot be read refuses only what names it', async () => {
        // Given - a Linux machine, and the fleet followed at a clone whose folder was then moved
        const { engine, place } = await openedOver('linux');
        const made = await started(place);
        const clone = cloned(homed());
        said(place, ['sources', 'add', 'fleet', '--clone', clone]);
        renameSync(clone, `${clone}-away`);

        // When - a file of the store and one of the fleet are planned, and the Library is listed
        const shipped = asked(place, 'machinefile', 'plan', '@spwn/developer', '--on', 'dev');
        const theirs = asked(place, 'machinefile', 'plan', '@fleet/workshop', '--on', 'dev');
        const listed = asked(place, 'library', 'list');
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - the first is planned, the second is refused with the source named, and the list says which is unread
        expect([made, refusal(shipped), refusal(theirs), ended]).toStrictEqual([
            [true, true],
            done,
            [1, 'library.unreadable', ''],
            0,
        ]);
        expect(subject(theirs)).toContain('fleet');
        expect(JSON.stringify(answer(listed))).toContain('"source":"fleet","kinds":[],"unread":"');
    }, 90_000);
});
