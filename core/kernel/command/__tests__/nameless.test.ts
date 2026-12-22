import { isGiven, typedOf } from '../../confirmation/confirmation.ts';
import { background } from '../../confirmation/context.ts';
import { shownOf } from '../../confirmation/shown.ts';
import { nameless } from '../nameless.ts';

describe('nameless', () => {
    test.each([
        ['a yes', { named: false, seen: 'm', typed: '', yes: true }, [true, '', 'm']],
        [
            'a name typed',
            { named: true, seen: 'm', typed: 'mini', yes: false },
            [true, 'mini', 'm'],
        ],
        [
            'a name no question asked',
            { named: true, typed: 'mini', yes: false },
            [false, 'mini', ''],
        ],
    ] as const)('a call that asks a yes reads %s with the mark it answers', (_what, said, held) => {
        // Given - the word a face hands a call that asks a plain yes

        // When - the word is read
        const read = nameless(background(), said);

        // Then - the mark goes with the word, and a name typed counts only at a question that carried one
        expect([isGiven(read), typedOf(read), shownOf(read)]).toStrictEqual([...held]);
    });
});
