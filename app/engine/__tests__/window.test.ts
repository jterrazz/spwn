import { realKernel } from '@spwn/core/engine/system';
import { readFileSync } from 'node:fs';

import {
    contributionsFile,
    emitContributions,
    emitQuestions,
    programContributions,
    programQuestions,
    questionsFile,
} from './__setup__/window.ts';

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

describe('window', () => {
    test('the questions the window says are the ones the program declares, as generated', () => {
        // Given - the file the window imports, and what the program's declarations generate
        const written = readFileSync(questionsFile, 'utf8');

        // Then - the file is what its source generates: a question added to a declaration and not generated is red here
        expect(written).toBe(emitQuestions(programQuestions(kernel)));
    });

    test('the contributions the window draws are the program’s extensions, as generated', () => {
        // Given - the file the window imports, and what the program's list generates
        const written = readFileSync(contributionsFile, 'utf8');

        // Then - the file is what its source generates
        expect(written).toBe(emitContributions(programContributions()));
    });

    test('the program’s questions are its extensions’ and its core bricks’, of calls it declares alone', () => {
        // When - the program's questions are read
        const questions = programQuestions(kernel);

        // Then - a core brick's, an extension's, and none of a call the program does not declare
        expect([
            questions['machines.delete']?.title,
            questions['storage.erase']?.title,
            questions['agents.delete'],
        ]).toStrictEqual(['Delete this machine?', 'Erase the data of this plugin?', undefined]);
        expect(Object.keys(questions).toSorted()).toStrictEqual(Object.keys(questions));
    });

    test('a question is written in the quotes that need no escape, and each in the order of its call', () => {
        // Given - two questions out of order, one whose words hold an apostrophe
        const given = {
            'two.a': { detail: 'It goes.', loses: 'Nothing.', title: 'Go?' },
            'one.a': { detail: "The machine's disk.", loses: 'All "of" it.', title: 'Erase?' },
        };

        // Then - sorted by call, a text with an apostrophe in double quotes
        expect(emitQuestions(given)).toBe(
            [
                "import type { Question } from '@spwn/core/extension/display';",
                '',
                '/** The question each call that asks says before it runs, by the name of the call; written by `make generate` from the declarations. */',
                'export const questions: Readonly<Record<string, Question>> = {',
                "    'one.a': {",
                '        detail: "The machine\'s disk.",',
                '        loses: \'All "of" it.\',',
                "        title: 'Erase?',",
                '    },',
                "    'two.a': {",
                "        detail: 'It goes.',",
                "        loses: 'Nothing.',",
                "        title: 'Go?',",
                '    },',
                '};',
                '',
            ].join('\n'),
        );
    });

    test.each([
        ['a backslash', String.raw`C:\disk`],
        ['a line’s end', 'One.\nTwo.'],
    ])('a question whose words hold %s is refused, never written as another text', (_kind, words) => {
        // Given - a question whose detail holds an escape
        const given = { 'one.a': { detail: words, loses: 'Nothing.', title: 'Go?' } };

        // Then - generating it is refused
        expect(() => emitQuestions(given)).toThrow('holds an escape');
    });

    test('the program’s contributions are its extensions in its order, each with what an engine answers of it', () => {
        // When - the program's contributions are read
        const contributions = programContributions();

        // Then - the extensions of the program's list, a page's icon and order where it lists one
        expect(contributions.map((one) => one.name)).toStrictEqual([
            'accounts',
            'activity',
            'awake',
            'automations',
            'ports',
            'servers',
            'storage',
        ]);
        expect(contributions.find((one) => one.name === 'storage')).toStrictEqual({
            checks: ['nearly-full'],
            histories: [],
            listed: { icon: 'database', order: 2 },
            name: 'storage',
            outline: false,
            space: 'machine',
            title: 'Storage',
        });
    });
});
