import { bind } from '../../call/call.ts';
import { isGiven, typedOf } from '../../confirmation/confirmation.ts';
import { background } from '../../confirmation/context.ts';
import { shownOf } from '../../confirmation/shown.ts';
import { wire } from '../../schema/schema.ts';
import { worded } from '../word.ts';

describe('marked', () => {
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
        // Given - a call that asks a plain yes
        const yes = bind(
            {
                answers: wire.any(),
                confirm: () => ({ consequence: 'it' }),
                errors: [],
                example: 'specimen it',
                inputs: {},
                mark: 'confirm',
                name: 'specimen.it',
                summary: 'It.',
            },
            async () => await Promise.resolve(''),
        );

        // When - a face hands its word
        const read = worded(background(), yes.meta(), '{}', said);

        // Then - the mark goes with the word, and a name typed counts only at a question that carried one
        expect([isGiven(read), typedOf(read), shownOf(read)]).toStrictEqual([...held]);
    });
});
