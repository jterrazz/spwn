import { background } from '@spwn/core/kernel/confirmation/context';

import { spelled } from '../spelled.ts';
import { names } from './__setup__/specimens.ts';
import { boxed, fleetOf, unread } from './__setup__/spelled.ts';

// value: the machine an act's keys are named by, over a fleet.
async function keyed(name: string, machine: string, identified = fleetOf(boxed)): Promise<unknown> {
    const words = await spelled({ identified, idOf: names.idOf })(background(), name, { machine });
    return words.machine;
}

describe('spelled', () => {
    test.each([
        ['Dev Box', 'dev-1'],
        ['dev-1', 'dev-1'],
        ['Unknown', 'unknown'],
        ['', ''],
    ])('« %s » is keyed as « %s »', async (machine, key) => {
        // Given - a fleet that knows Dev Box as dev-1
        const act = 'machinefile.apply';

        // When - the word is read
        const read = await keyed(act, machine);

        // Then - it is the id of the machine, or the one it would have
        expect(read).toBe(key);
    });

    test.each(['machines.exec', 'plugins.install'])('%s is keyed by the id', async (act) => {
        // Given - a machine named by its name
        const machine = 'Dev Box';

        // When - the word is read
        const read = await keyed(act, machine);

        // Then - it is the id every act of that machine shares
        expect(read).toBe('dev-1');
    });

    test('a fleet that cannot be read names no machine', async () => {
        // Given - a fleet that fails
        const act = 'machinefile.follow';

        // When - a word is read
        const read = await keyed(act, 'Dev Box', unread);

        // Then - the act names no machine, so it takes the turn whole
        expect(read).toBe('');
    });

    test('an act that lends nothing keeps its word', async () => {
        // Given - an act that holds the turn to its end
        const act = 'machines.stop';

        // When - its machine is read
        const read = await keyed(act, 'Dev Box');

        // Then - the word is as it was typed
        expect(read).toBe('Dev Box');
    });
});
