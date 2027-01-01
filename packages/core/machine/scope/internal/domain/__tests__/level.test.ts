import { keptFor, levelOf, looks } from '../level.ts';

describe('level', () => {
    test('a machine stands at the highest scope it is given, and at the first when it is given none', () => {
        // Given - no scope, an empty list, the least, and two out of order
        const given = [undefined, [], ['machines:view'], ['machines:manage', 'machines:use']];

        // When - each is read as a level, and as what the memory keeps for it
        const levels = given.map(levelOf);

        // Then - the least is the first level, which the memory keeps no word for
        expect(levels).toStrictEqual([looks, looks, looks, 2]);
        expect(levels.map(keptFor)).toStrictEqual([[], [], [], ['machines:manage']]);
    });
});
