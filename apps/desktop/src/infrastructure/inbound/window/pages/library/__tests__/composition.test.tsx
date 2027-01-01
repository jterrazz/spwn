import { component, content } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Composed } from '../../../../../../application/fleet/composed.ts';
import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import type { Machine, MachineMachinefile } from '../../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../../application/fleet/read.ts';
import type { Read } from '../../../../../../application/fleet/read.ts';
import { FIXED_NOW, fresh, instantsAt } from '../../../../../outbound/fixture/state.ts';
import { devicesOf, libraryOf } from '../../../../../outbound/fixture/world.ts';
import { fleetOf } from '../../../overlays/__tests__/world.ts';
import { Composition } from '../composition.tsx';
import type { Opened } from '../opened.ts';
import { Paged } from './paged.tsx';

const LIBRARY = libraryOf('drawn');
const DEVICES = devicesOf(fresh(false), 'drawn', instantsAt(FIXED_NOW));
const file: Composed = {
    faults: [],
    file: 'webdev',
    others: [],
    packs: [],
    parents: [],
    plugins: [],
    writable: true,
};
const idle = (): void => undefined;
const silent = () => idle;

// value: the page of a file followed by one machine per state given, and what was asked of each.
function followedBy(powers: readonly Machine['power'][]) {
    const entry = LIBRARY.find((one) => one.id === file.file);
    const [device] = DEVICES;
    const machine = device && servedOf(device.machines)?.[0];
    if (entry === undefined || device === undefined || machine === undefined) {
        throw new Error('the fixture holds no machine to copy');
    }
    const machines = powers.map((power, index) => {
        const id = `follower-${String(index)}`;
        return { ...machine, id, machinefile: file.file, name: id, power };
    });
    const every: Opened = {
        apply: idle,
        checks: [],
        devices: [{ ...device, machinefile: 'host', machines }],
        docs: idle,
        entry,
        needs: [],
        open: idle,
        operations: [],
        source: 'engine',
        spawn: idle,
    };
    const fifth = Promise.withResolvers<undefined>();
    const asked = new Map<string, (read: Read<MachineMachinefile>) => void>();
    const fleet: Fleet = {
        ...fleetOf(),
        composing: {
            foretell: async () => await Promise.resolve({ kind: 'same' }),
            granted: () => silent,
            of: () => silent,
            text: () => silent,
        },
        machinefile: (id) => (tell) => {
            asked.set(id, tell);
            if (asked.size === 5) {
                fifth.resolve(undefined);
            }
            return idle;
        },
    };
    const reading = {
        read: { at: 1, kept: false, kind: 'read', value: file },
        renew: idle,
    } as const;
    const page = (
        <Paged fleet={fleet}>
            <Composition every={every} library={LIBRARY} reading={reading} />
        </Paged>
    );
    return { asked, fifth: fifth.promise, page };
}

const UNREAD = { kind: 'unread', said: 'no answer' } as const;

describe('composition', () => {
    test('a stopped machine is said to be stopped, and only a running one to be unreadable', async () => {
        // Given - one of each, and neither could be compared
        const { asked, page } = followedBy(['stopped', 'running']);
        const drawn = await component.render(page, async (visitor) => {
            asked.get('follower-0')?.(UNREAD);
            asked.get('follower-1')?.(UNREAD);
            await visitor.see(content('Could not be compared with its file'));
            await visitor.see(content('Not running, so not compared with its file'));
        });

        // Then - each has its own reason
        expect(drawn.content.text).toMatch(
            /follower-0\s*Not running.*follower-1\s*Could not be compared/su,
        );
    });

    test('a file with many machines compares a few at a time, from the top', async () => {
        // Given - twenty machines
        const { asked, fifth, page } = followedBy(
            Array.from({ length: 20 }, () => 'running' as const),
        );
        const seen: (readonly string[])[] = [];
        await component.render(page, async (visitor) => {
            await visitor.see(content('follower-19'));
            seen.push([...asked.keys()]);

            // When - the second of them answers
            asked.get('follower-1')?.(UNREAD);
            await fifth;
            await visitor.see(content('Could not be compared with its file'));
            seen.push([...asked.keys()]);
        });

        // Then - four were asked, and one more took its place
        const first = ['follower-0', 'follower-1', 'follower-2', 'follower-3'];
        expect(seen).toStrictEqual([first, [...first, 'follower-4']]);
    });
});
