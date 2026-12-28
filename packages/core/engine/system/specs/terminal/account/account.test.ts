import { Places } from '../../../__tests__/environment/installed.ts';
import { account, realKernel } from '../../../composition.ts';
import type { Account, Answer, Door } from '../../../contract/kernel.ts';
import { kernelDoor } from '../../../internal/infrastructure/local/__tests__/support/door.ts';
import { ending } from '../../../internal/infrastructure/local/__tests__/support/ending.ts';
import {
    onGuest,
    settled,
} from '../../../internal/infrastructure/local/__tests__/support/guest.ts';
import { temporaryFolder } from '../../../internal/infrastructure/local/__tests__/support/temporary.ts';

const places = new Places(temporaryFolder);

afterEach(settled);

afterAll(() => {
    places.end();
});

// value: a door whose list of users answers the account given, every other verb the real door's.
function answering(door: Door, told: Answer<Account>): Door {
    return { ...door, getpwuid: async () => await Promise.resolve(told) };
}

onGuest('account', () => {
    test("the home of the account is its user's in the system's list, whole and clean, or none", async () => {
        // Given - the real door, and doors whose list says a home that is not whole, not clean, or says nothing
        const { door, state } = await kernelDoor(realKernel(ending), temporaryFolder);
        places.adopt(state);
        const listed = await door.getpwuid();
        const homes = ['users/neo', '/home/neo/', '/home/../neo', ''];
        const homeOf = async (home: string): Promise<string> =>
            await account(answering(door, { value: { home, name: 'neo' } }));

        // When - the home of each is read
        const real = await account(door);
        const others = await Promise.all(homes.map(async (home) => await homeOf(home)));
        const unread = await account(answering(door, { errno: door.constants.EIO }));

        // Then - the real one is its list's, and none of the others is a home
        expect(real).toBe('value' in listed ? listed.value.home : 'unread');
        expect(real.startsWith('/')).toBe(true);
        expect([...others, unread]).toStrictEqual(['', '', '', '', '']);
    });
});
