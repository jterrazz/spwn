import { settled } from '@spwn/test/double';
import { renameSync } from 'node:fs';
import { join } from 'node:path';

import type { Home } from '../../../../../extension/machine.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import {
    cleared,
    ended,
    homed,
    laid,
    madeHome,
    shell,
    textOf,
} from '../../../__tests__/engine/guest/guest.ts';
import { guestHome } from '../../../internal/application/door.ts';

// value: what tells npm's folder of a guest.
async function told(door: Home): Promise<string> {
    const { is } = await door.identity(background(), '.npm');
    return is;
}

// value: how the erase of npm's folder as one shown ends.
async function erased(door: Home, shown: string): Promise<string> {
    return await ended(door.erase(background(), '.npm', shown));
}

describe('identity', () => {
    afterEach(settled);

    afterAll(cleared);

    test('a folder is told by what it is and never by what it holds, and an erase of one shown takes no other', async () => {
        // Given - a folder of two guests of one image, whose creation alone tells them apart
        const home = madeHome();
        laid(home, { '.npm/a': 'x' });
        const first = guestHome('dev', shell(home, []), 'first');
        const again = guestHome('dev', shell(home, []), 'again');
        const shown = await told(first);
        const remade = await told(again);

        // When - it holds more, then another takes its place, and each is erased as the one shown
        laid(home, { '.npm/b': 'y' });
        const more = await told(first);
        const other = await erased(again, shown);
        renameSync(join(home, '.npm'), join(home, 'aside'));
        laid(home, { '.npm/c': 'z' });
        const placed = await erased(first, shown);

        // Then - what it holds changes nothing, and neither another guest nor another folder is erased
        expect([more === shown, remade === shown, other, placed]).toStrictEqual([
            true,
            false,
            'system.changed',
            'system.changed',
        ]);
        expect([textOf(home, '.npm/c'), textOf(home, 'aside/a')]).toStrictEqual(['z', 'x']);
    });

    test('the folder shown is erased, and a folder that is not there has no identity', async () => {
        // Given - a folder, and what tells it
        const home = madeHome();
        laid(home, { '.npm/a': 'x' });
        const { home: door } = homed(home);
        const shown = await told(door);

        // When - it is erased as the one shown
        const said = await erased(door, shown);

        // Then - it went, and nothing tells it any more
        expect([said, await door.identity(background(), '.npm')]).toStrictEqual([
            'kept',
            { is: '', sure: true },
        ]);
    });

    test('a guest whose disk does not say when a folder was made tells it, and says it is not sure', async () => {
        // Given - guests that say it was made at no time, in the words of each system, and one that says when
        const sure: boolean[] = [];

        // When - each tells the folder
        for (const output of ['1:2:0', '1:2:-', '1:2:3']) {
            const door = guestHome('dev', async () => await Promise.resolve({ exit: 0, output }));
            const found = await door.identity(background(), '.npm');
            sure.push(found.sure);
        }

        // Then - only the last is sure
        expect(sure).toStrictEqual([false, false, true]);
    });
});
