import { sound } from '../name.ts';

describe('name', () => {
    test('testANameIsAWordEveryDeviceTakesAsItIs: lowercase letters, digits and dashes, a letter first, no dash last, 63 at most', () => {
        // Given - names every device takes, and names one would not
        const taken = ['macbook', 'mac-mini', 'm2', 'a'.repeat(63)];
        const refused = [
            '',
            'MacBook',
            '2mac',
            'mac-',
            '-mac',
            'mac mini',
            'mac.local',
            'mac/mini',
            '../mac',
            'a'.repeat(64),
            'macé',
        ];

        // When - each is judged
        const judged = [taken.map((name) => sound(name)), refused.map((name) => sound(name))];

        // Then - the first are taken and the others refused
        expect(judged).toStrictEqual([taken.map(() => true), refused.map(() => false)]);
    });
});
