import { effect, label, link, roleWord } from '../shape.ts';
import type { Role } from '../shape.ts';

describe('shape', () => {
    test('testARoleIsSaidInItsWord', () => {
        // Given - the three roles a property has
        const roles: readonly Role[] = [label, link, effect];

        // Then - each is said by the word the page lists it with
        expect(roles.map((one) => roleWord(one))).toStrictEqual(['label', 'link', 'effect']);
    });
});
