import { rmSync } from 'node:fs';

import { account, realKernel } from '../../composition.ts';
import type { Account, Answer, Door } from '../../contract/kernel.ts';
import { kernelDoor } from '../../internal/infrastructure/local/__tests__/__setup__/door.ts';
import { onGuest } from '../../internal/infrastructure/local/__tests__/__setup__/guest.ts';
import { ending } from '../../internal/infrastructure/local/__tests__/__setup__/ending.ts';

const made: string[] = [];

// value: a door whose list of users answers the account given, every other verb the real door's.
function answering(door: Door, told: Answer<Account>): Door {
    return { ...door, getpwuid: async () => await Promise.resolve(told) };
}

onGuest('account', () => {
    test("the home of the account is the system's list of users' own for this process's user, whole and clean, or none", async () => {
        // Given - the real door, and doors whose list says a home that is not whole, not clean, or says nothing
        const { door, state } = await kernelDoor(realKernel(ending));
        made.push(state);
        const listed = await door.getpwuid();
        const homes = ['users/neo', '/home/neo/', '/home/../neo', ''];

        // When - the home of each is read
        const real = await account(door);
        const others = await Promise.all(
            homes.map(async (home) => await account(answering(door, { value: { home, name: 'neo' } }))),
        );
        const unread = await account(answering(door, { errno: door.constants.EIO }));

        // Then - the real one is its list's, and none of the others is a home
        expect(real).toBe('value' in listed ? listed.value.home : 'unread');
        expect(real.startsWith('/')).toBe(true);
        expect([...others, unread]).toStrictEqual(['', '', '', '', '']);
    });
});

afterAll(() => {
    for (const at of made) {
        rmSync(at, { force: true, recursive: true });
    }
});
