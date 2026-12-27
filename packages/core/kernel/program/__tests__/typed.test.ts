import { folder, typed } from '../typed.ts';

describe('typed', () => {
    test('a command is shown by the program that is running, and nothing else is rewritten', () => {
        // Given - a sentence that shows two commands, the name of the app, and a name that only starts as the program's
        const said =
            'run `spwn machines list`, then "spwn doctor": Spwn keeps `spwn-old x` and myspwn y';

        // Then - each command by the name given, once however often it is filled, and as written by the release
        const next =
            'run `spwn-next machines list`, then "spwn-next doctor": Spwn keeps `spwn-old x` and myspwn y';
        expect([
            typed(said),
            typed(typed(said)),
            typed(said, 'spwn'),
            typed(said, ''),
        ]).toStrictEqual([next, next, said, said]);
    });

    test('the folder of its state is the one of the program that is running', () => {
        // Given - a sentence that shows a file of that folder
        const said = `move ${folder}memory.db`;

        // Then - it is the folder of this build, once however often it is filled, and of the release when it says it
        const next = 'move ~/.local/state/spwn-next/memory.db';
        expect([typed(said), typed(typed(said)), typed(said, 'spwn')]).toStrictEqual([
            next,
            next,
            'move ~/.local/state/spwn/memory.db',
        ]);
    });
});
