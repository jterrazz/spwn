import { readFileSync } from 'node:fs';

import { asked, two } from '../../../__tests__/navigation/given.ts';
import { compose } from '../../../composition.ts';

// value: the part of the navigation the golden holds, written compact, keys in the order they were written.
function machineOf(answer: string): string {
    const read: unknown = JSON.parse(answer);
    if (typeof read !== 'object' || read === null) {
        return '';
    }
    return JSON.stringify(Object.entries(read).find(([key]) => key === 'machine')?.[1]);
}

describe('trees', () => {
    test('testTheMachineTreeIsTheGolden', async () => {
        // Given - two machines, one of which needs its owner, and the golden of the Machine tree
        const handlers = compose({
            machines: two,
            needs: async (_context, machine) => await Promise.resolve(machine === 'lab' ? 2 : 0),
            pages: [],
        });
        const golden = readFileSync(new URL('__fixtures__/machine.json', import.meta.url), 'utf8');

        // When - the tree is read
        const [answer, error] = await asked(handlers, 'navigation.read', '');

        // Then - its Machine tree is the golden, read compact, so a hand edit or a change the file does not follow is red
        expect(error).toBeUndefined();
        expect(machineOf(answer)).toBe(JSON.stringify(JSON.parse(golden)));
    });
});
