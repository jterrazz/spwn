import { madeOf } from '../handmade.ts';

const one = { fix: 'Install it again', plugin: 'one', why: 'its file is gone' } as const;
const two = { fix: 'Install it again', plugin: 'one', why: 'its block was changed' } as const;

describe('handmade', () => {
    test('a thing gone is said before one changed, each why once, and another plugin has none', () => {
        // Given - one plugin whose block was changed and whose file is gone
        const all = [
            { ...two, state: 'changed' },
            { ...one, state: 'gone' },
        ] as const;

        // Then - its row says gone, both whys, and one repair
        expect(madeOf(all, 'one')).toStrictEqual({
            handmade: {
                fix: 'Install it again',
                state: 'gone',
                why: 'its block was changed. its file is gone',
            },
        });
        expect(madeOf(all, 'other')).toStrictEqual({});
    });
});
