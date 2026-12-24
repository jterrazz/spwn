import { background } from '@spwn/core/kernel/confirmation/context';

import { spelled } from '../spelled.ts';
import { names } from './__setup__/specimens.ts';
import { boxed, fleetOf, unread } from './__setup__/spelled.ts';

// value: the machines an act's keys are named by, over a fleet.
async function keyed(name: string, line: object, identified = fleetOf(boxed)): Promise<unknown> {
    const words = await spelled({ identified, idOf: names.idOf })(background(), name, { ...line });
    return words.named;
}

describe('spelled', () => {
    test.each([
        ['Dev Box', ['dev-1']],
        ['dev-1', ['dev-1']],
        ['Unknown', ['unknown']],
        ['', []],
    ])('« %s » is keyed as %j', async (machine, keys) => {
        // Given - a fleet that knows Dev Box as dev-1
        const act = 'machinefile.apply';

        // When - the word is read
        const read = await keyed(act, { machine });

        // Then - it is the id of the machine, or the one it would have
        expect(read).toStrictEqual(keys);
    });

    test.each([
        ['machines.exec', { machine: 'Dev Box' }, ['dev-1']],
        ['machines.delete', { name: 'Dev Box' }, ['dev-1']],
        ['machines.cp', { destination: 'other:/tmp', source: 'Dev Box:/a' }, ['dev-1', 'other']],
        ['machines.cp', { destination: './b:c', source: 'dev-1:/a' }, ['dev-1']],
        ['settings.set', { all: true, machine: 'Dev Box' }, []],
        ['settings.set', { all: 'false', machine: 'Dev Box' }, ['dev-1']],
        ['engine.quit', { named: ['dev-1'] }, []],
    ])('%s of %j is keyed by the ids %j', async (act, line, ids) => {
        // Given - a line that names its machines in the words of its act

        // When - they are read
        const read = await keyed(act, line);

        // Then - they are the ids every act of those machines shares, and none a line says itself
        expect(read).toStrictEqual(ids);
    });

    test('a fleet that cannot be read names no machine', async () => {
        // Given - a fleet that fails
        const act = 'machinefile.follow';

        // When - a word is read
        const read = await keyed(act, { machine: 'Dev Box' }, unread);

        // Then - the act names no machine, so it takes the turn whole
        expect(read).toStrictEqual(['']);
    });
});
