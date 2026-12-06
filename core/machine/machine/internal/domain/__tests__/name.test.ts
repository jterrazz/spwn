import { computerNamed } from '../name.ts';

describe('name', () => {
    test('testANameIsAWordEveryDeviceTakesAsItIs: the owner names a computer freely, 1 to 64 characters tidied, nothing unseen, never This Mac (plan amendment 193 (3))', () => {
        // Given - names the owner types, his Mac's own among them, and names no computer takes
        const taken = [
            ['Macbook', 'Macbook'],
            ['Mac Mini', 'Mac Mini'],
            ['  Mac   Mini  ', 'Mac Mini'],
            ['Mac de Jean-Baptiste', 'Mac de Jean-Baptiste'],
            ['Café', 'Café'],
            ['macbook', 'macbook'],
            ['é'.repeat(64), 'é'.repeat(64)],
        ];
        const refused = [
            '',
            '   ',
            'a'.repeat(65),
            `Mac${String.fromCodePoint(0x20_0b)}Mini`,
            'Mac\nMini',
        ];
        const computers = ['This Mac', 'this-mac'];

        // When - each is judged
        const judged = [
            taken.map(([typed]) => computerNamed(typed ?? '')),
            refused.map((typed) => computerNamed(typed)),
            computers.map((typed) => computerNamed(typed)),
        ];

        // Then - each name is kept tidied, as typed otherwise; each other is refused for its form, or, This Mac's
        // own word, for being it, one cause each (GUIDE-FIX finding 5)
        expect(judged).toStrictEqual([
            taken.map(([, tidied]) => ({ name: tidied })),
            refused.map(() => ({ refused: 'form' })),
            computers.map(() => ({ refused: 'this-mac' })),
        ]);
    });
});
