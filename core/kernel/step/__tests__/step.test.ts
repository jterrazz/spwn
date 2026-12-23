import { hold, mostInput } from '../../secret/value.ts';
import { Step, writes, writesUnknown } from '../step.ts';

describe('step', () => {
    test('testAStepIsBuiltOnlyByItsTwoConstructors', () => {
        // Given - a step built by its constructor

        // Then - it has no field a literal could write
        expect(Object.keys(writes('write the key', ['git', 'config'], '.gitconfig'))).toStrictEqual(
            [],
        );
    });

    test('testAStepSaysItsWritesOrWhyItCannot', () => {
        // Given - a step of each kind, and steps that say too little
        const cases: readonly (readonly [string, Step, string])[] = [
            [
                'a step that writes a file',
                writes('write the key', ['git', 'config'], '.gitconfig'),
                '',
            ],
            ['a step that writes nothing', writes('say hello', ['echo', 'hello']), ''],
            [
                'a step whose writes cannot be said',
                writesUnknown(
                    'run the script',
                    ['bash', '-c', 'x'],
                    'a script says nothing of what it writes',
                ),
                '',
            ],
            // @ts-expect-error -- a step is built by writes and writesUnknown alone
            ['a step built by neither', new Step(), 'it says or runs nothing'],
            ['a step that runs nothing', writes('say hello', []), 'it says or runs nothing'],
            [
                'unknown writes with no reason',
                writesUnknown('run it', ['x'], ''),
                'it was built by neither Writes nor WritesUnknown',
            ],
        ];

        // Then - each is sound, or says why it is not
        expect(cases.map(([does, given]) => [does, given.sound()?.message ?? ''])).toStrictEqual(
            cases.map(([does, , says]) => [does, says]),
        );
    });

    test('testAStepKeepsWhatItWasBuiltWith', () => {
        // Given - a step built from a command changed after
        const run = ['git', 'config'];
        const built = writes('write the key', run, '.gitconfig').asRoot();
        run[0] = 'rm';

        // Then - the step kept what it was built with
        expect([built.run()[0], built.root(), built.files(), built.does()]).toStrictEqual([
            'git',
            true,
            ['.gitconfig'],
            'write the key',
        ]);
        expect(writesUnknown('run', ['x'], 'a script').unknown()).toStrictEqual(['a script', true]);
        expect(built.unknown()[1]).toBe(false);
    });

    test('a step says which item it is about apart from its words, whatever is said of it after', () => {
        // Given - a step about one item, and one about none
        const built = writes('fetch it', ['curl', 'x'], 'x')
            .of('@spwn/jq')
            .asRoot()
            .saying('get it');

        // Then - the item is read on its own
        expect([built.about(), built.does(), writes('say', ['say']).about()]).toStrictEqual([
            '@spwn/jq',
            'get it',
            '',
        ]);
    });

    test('a step handed an input keeps it apart from what it says, and one past the bound is not sound', () => {
        // Given - a step given an input, then said in other words
        const input = hold('', new TextEncoder().encode('orchid'));
        const long = hold('', new Uint8Array(mostInput + 1));
        const built = writes('fetch it', ['curl', '-K', '-'], 'x').given(input).saying('get it');

        // Then - its words hold none of it, and it is refused past the bound
        expect([built.does(), built.run(), built.input()]).toStrictEqual([
            'get it',
            ['curl', '-K', '-'],
            input,
        ]);
        expect(built.sound()).toBeUndefined();
        expect(built.given(long).sound()?.message).toBe(
            'its input is past the 262144 bytes a command is handed',
        );
    });
});
