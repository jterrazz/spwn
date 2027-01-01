import { component } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Composing, Granted } from '../../../../../../application/fleet/composed.ts';
import type { JournalEntry } from '../../../../../../application/fleet/entry.ts';
import type { Follow } from '../../../../../../application/fleet/read.ts';
import { fleetOf, once } from '../../../pages/machine/__tests__/fixture.tsx';
import { seatOf } from '../../../pages/machine/machine.ts';
import { unread } from '../../extensions/__tests__/demo.ts';
import { drawn, heard } from '../../extensions/__tests__/drawn.tsx';
import { Family } from '../family.tsx';

const ID = 'domekitchen-linux';
const FLEET = fleetOf();
const PLACE = seatOf(once(FLEET.devices), ID);

const reading =
    <T,>(value: T): Follow<T> =>
    (say) => {
        say({ at: 0, kept: false, kind: 'read', value });
        return () => undefined;
    };

// value: what the page of a machine says of its family, when the engine grants it this and can read no file of the
// value: Library.
async function told(granted: Granted): Promise<string> {
    if (PLACE?.kind !== 'machine') {
        throw new Error('the fixture holds the machine');
    }
    const composing: Composing = {
        foretell: async () => await Promise.reject(new Error('nothing is foretold here')),
        granted: () => reading(granted),
        of: () => unread('The engine is away.'),
        text: () => unread('The engine is away.'),
    };
    const fleet = { ...FLEET, composing, journal: reading<readonly JournalEntry[]>([]) };
    const { content } = await component.render(drawn(<Family seat={PLACE} />, fleet, heard()));
    return content.text;
}

describe('family', () => {
    test('a machine given nothing, that made and asked nothing, has nothing more on its page', async () => {
        // Given - the rights of an ordinary machine
        const said = await told({ protection: false });

        // Then - not a word, not a title
        expect(said).toBe('');
    });

    test('a right is said even when the file that gives it cannot be read', async () => {
        // Given - a protected machine that may manage the others
        const said = await told({ protection: true, scope: 'machines:manage' });

        // Then - what it may do is there, and the file is not named
        expect(said).toContain('create machines, and start, stop or delete the ones it made');
        expect(said).toContain('Protected');
        expect(said).toContain('Its Machinefile gives this.');
    });
});
