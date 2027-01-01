import { component, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import type { JournalEntry, Operation } from '../../../../../../application/fleet/model.ts';
import { Overlaying } from '../../../overlays/__tests__/given.tsx';
import { Composed } from '../../../shell/composed.tsx';
import { module } from '../page.tsx';
import { fleetOf, NOW } from './fixture.tsx';

const CREATE = 'machines.create';
const DELETE = 'machines.delete';
const GONE = 'This machine is gone';

// value: the page of an address on a fleet, once its title is drawn.
const drawnAt = async (address: string, title: string, fleet: Fleet): Promise<string> => {
    globalThis.history.replaceState(null, '', `#/machine/${address}/overview`);
    const result = await component.render(
        <Overlaying seen={[]}>
            <Composed
                clock={() => NOW}
                find={() => undefined}
                fleet={fleet}
                pages={[module]}
                tabs={[]}
            />
        </Overlaying>,
        async (visitor) => {
            await visitor.see(heading(title));
        },
    );
    return result.content.text;
};

const line = (at: number, who: string, more: Partial<JournalEntry> = {}): JournalEntry => ({
    at,
    duration: 1000,
    result: 'done',
    what: who,
    where: 'lab',
    who,
    ...more,
});

const tried = {
    asker: { creation: 'dev@20261130T000000Z', name: 'dev' },
    result: 'failed',
    sentence: 'no image is named so',
} as const;

// value: the demo with these lines and operations alone.
function keeping(journal: readonly JournalEntry[], operations: readonly Operation[] = []): Fleet {
    const at = NOW;
    return {
        ...fleetOf(),
        journal: (heard) => {
            heard({ at, kept: false, kind: 'read', value: journal });
            return () => undefined;
        },
        operations: (heard) => {
            heard({ at, kept: false, kind: 'read', value: operations });
            return () => undefined;
        },
    };
}

// value: the creation of lab that failed, as the engine still keeps it.
const failedCreate = (started: number): Operation => ({
    cancellable: false,
    ended: started + 500,
    id: 'op-1',
    label: 'Creating lab',
    spawn: true,
    started,
    state: 'failed',
    step: 0,
    stepStarted: started,
    steps: [],
    target: 'lab',
});

describe('gone', () => {
    test('a creation another machine failed hides no delete of the owner', async () => {
        // Given - lab deleted, then dev that could not make one of that name, its operation still kept or not
        const lines = [line(NOW - 60_000, DELETE), line(NOW - 1000, CREATE, tried)];

        // When - the page of lab is drawn for each
        const texts = [
            await drawnAt('lab', GONE, keeping(lines)),
            await drawnAt('lab', GONE, keeping(lines, [failedCreate(NOW - 900)])),
        ];

        // Then - it is said deleted
        const said = 'It was deleted. Its journal lines stay.';
        expect(texts.map((text) => text.includes(said))).toStrictEqual([true, true]);
    });

    test('a creation the owner failed after a delete is still said, and one a machine alone tried', async () => {
        // Given - lab deleted then not made by the owner, and a lab only dev ever asked for
        const own = [
            line(NOW - 60_000, DELETE),
            line(NOW - 1000, CREATE, { result: 'failed', sentence: 'no image is named so' }),
        ];
        const alone = [line(NOW - 1000, CREATE, tried)];

        // When - the page of lab is drawn for each
        const texts = [
            await drawnAt('lab', 'lab was not made', keeping(own)),
            await drawnAt('lab', 'lab was not made', keeping(own, [failedCreate(NOW - 900)])),
            await drawnAt('lab', 'lab was not made', keeping(alone)),
        ];

        // Then - none is said deleted
        expect(texts.join(' ')).not.toMatch(/was deleted/u);
    });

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
