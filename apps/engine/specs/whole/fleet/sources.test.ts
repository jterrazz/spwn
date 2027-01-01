import { cpSync } from 'node:fs';
import { join } from 'node:path';

import { endedWithin, homed, unmade } from '../__setup__/homes.ts';
import { openedOver } from './__setup__/fleet.ts';
import { asked, done, followed, refusal } from './__setup__/repairs.ts';

afterAll(async () => {
    await unmade();
});

const files = { 'plugins/word.yaml': "kind: plugin\nsummary: 'A word.'\n" };

describe('sources', () => {
    test('a folder open under a name is not taken by another folder, and another name, or its closing, opens the new one', async () => {
        // Given - an open folder, and the same files in another
        const { engine, place } = await openedOver('linux');
        const folder = followed(place, files);
        const other = join(homed(), 'other');
        cpSync(folder, other, { recursive: true });
        const open = (name: string) => asked(place, 'sources', 'open', other, '--name', name);

        // When - the other is opened under the same name, then each way its refusal says, and once more while it is open
        const refused = open('fleet');
        const renamed = open('second');
        const removed = asked(place, 'sources', 'remove', 'fleet', '--yes');
        const twice = open('fleet');
        asked(place, 'sources', 'remove', 'second', '--yes');
        const again = open('fleet');
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - each name and each folder is held once, and both ways end well
        expect([refused, renamed, removed, twice, again].map((ran) => refusal(ran))).toStrictEqual([
            [2, 'library.taken', ''],
            done,
            done,
            [2, 'library.taken', ''],
            done,
        ]);
        expect(ended).toBe(0);
    }, 120_000);
});
