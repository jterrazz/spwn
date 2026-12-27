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
    test('a source already followed at another address is not written over, and another name, or its removal, adds the new one', async () => {
        // Given - a source followed, and the same files at another address
        const { engine, place } = await openedOver('linux');
        const clone = followed(place, files);
        const other = join(homed(), 'other');
        cpSync(clone, other, { recursive: true });
        const add = (name: string) => asked(place, 'sources', 'add', name, '--clone', other);

        // When - the other is added under the same name, then each way its refusal says
        const refused = add('fleet');
        const renamed = add('second');
        const removed = asked(place, 'sources', 'remove', 'fleet', '--yes');
        const again = add('fleet');
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - refused by its code, and both ways end well
        expect([refused, renamed, removed, again].map((ran) => refusal(ran))).toStrictEqual([
            [2, 'library.taken', ''],
            done,
            done,
            done,
        ]);
        expect(ended).toBe(0);
    }, 120_000);
});
