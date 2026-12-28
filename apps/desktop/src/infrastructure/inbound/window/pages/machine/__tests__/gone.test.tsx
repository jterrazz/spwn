import { component, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import { Composed } from '../../../shell/composed.tsx';
import { module } from '../page.tsx';
import { fleetOf, NOW } from './fixture.tsx';

// value: the page of an address on a fleet, once its title is drawn.
const drawnAt = async (address: string, title: string, fleet: Fleet): Promise<string> => {
    globalThis.history.replaceState(null, '', `#/machine/${address}/overview`);
    const result = await component.render(
        <Composed
            clock={() => NOW}
            find={() => undefined}
            fleet={fleet}
            pages={[module]}
            tabs={[]}
        />,
        async (visitor) => {
            await visitor.see(heading(title));
        },
    );
    return result.content.text;
};

describe('gone', () => {
    test.each([
        ['linked', 'Only the way to it was removed.'],
        ['paired', 'Only its access to this Mac through Spwn was removed.'],
    ])('a Mac no longer %s is said so on its own page, never deleted', async (how, sentence) => {
        // Given - a fleet whose list of other Macs was read, and holds no far-mac
        const fleet = fleetOf();

        // When - the page of far-mac is drawn
        const text = await drawnAt(`${how}:far-mac`, `far-mac is no longer ${how}`, fleet);

        // Then - only what was removed is said, and its journal stays
        expect(text).toContain(`${sentence} Its journal lines stay.`);
        expect(text).not.toMatch(/deleted/iu);
    });

    test('a Mac is not said unlinked while the list of other Macs could not be read again', async () => {
        // Given - a fleet whose list of other Macs was read once, and could not be read again
        const drawn = fleetOf();
        const refresh = { kind: 'unread', said: 'the list is locked' } as const;
        const fleet: Fleet = {
            ...drawn,
            devices: (heard) =>
                drawn.devices((read) => {
                    heard(read.kind === 'read' ? { ...read, refresh } : read);
                }),
        };

        // When - the page of far-mac is drawn
        const text = await drawnAt('linked:far-mac', 'far-mac is not here', fleet);

        // Then - it is said not known, with the reason, and never deleted
        expect(text).toContain('it is not known whether it is still linked.');
        expect(text).toContain('list is locked');
        expect(text).not.toMatch(/no longer linked|deleted/iu);
    });
});
