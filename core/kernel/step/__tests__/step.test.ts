import { describe, expect, test } from 'bun:test';

import { Step, writes, writesUnknown } from '../step.ts';

describe('step', () => {
    test('TestAStepIsBuiltOnlyByItsTwoConstructors', () => {
        // Given - a step built by its constructor

        // Then - it has no field a literal could write
        expect(Object.keys(writes('write the key', ['git', 'config'], '.gitconfig'))).toEqual([]);
    });

    test('TestAStepSaysItsWritesOrWhyItCannot', () => {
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
        expect(cases.map(([does, given]) => [does, given.sound()?.message ?? ''])).toEqual(
            cases.map(([does, , says]) => [does, says]),
        );
    });

    test('TestAStepKeepsWhatItWasBuiltWith', () => {
        // Given - a step built from a command changed after
        const run = ['git', 'config'];
        const built = writes('write the key', run, '.gitconfig').asRoot();
        run[0] = 'rm';

        // Then - the step kept what it was built with
        expect([built.run()[0], built.root(), built.files(), built.does()]).toEqual([
            'git',
            true,
            ['.gitconfig'],
            'write the key',
        ]);
        expect(writesUnknown('run', ['x'], 'a script').unknown()).toEqual(['a script', true]);
        expect(built.unknown()[1]).toBe(false);
    });
});
