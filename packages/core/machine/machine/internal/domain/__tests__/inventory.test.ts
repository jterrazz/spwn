import { inventoryOf } from '../inventory.ts';

const made = '2026-11-30T00:00:00Z';
const one = { ephemeral: true, image: 'base', made, system: 'linux' };

describe('inventory', () => {
    test('a throwaway a machine made is no throwaway of the nightly rule, which takes those of the owner', () => {
        // Given - a throwaway of the owner, and one that dev made
        const claims = [
            { ...one, id: 'mine', name: 'mine' },
            { ...one, by: 'dev@20261130T000000Z', id: 'lab', name: 'lab' },
        ];

        // When - the inventory the rule reads is made
        const read = inventoryOf(claims);

        // Then - the owner's alone is one
        expect(read.map(({ ephemeral, id }) => [id, ephemeral])).toStrictEqual([
            ['mine', true],
            ['lab', false],
        ]);
    });
});
