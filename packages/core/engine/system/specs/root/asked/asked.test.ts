import { admin, context } from '../../../__tests__/environment/plan.ts';
import { Recorded } from '../../../__tests__/environment/runner.adapter.ts';
import type { Command, Ran } from '../../../contract/local.ts';
import { asked, patience } from '../../../internal/application/root/asked.ts';
import { asks, question } from '../../../internal/application/root/steps.ts';

// value: the question of a plan of one admin step, as sudo hands it to the program that asks the owner: each `%%` of
// the prompt one `%`.
const one = question(
    [admin('install git', 'apt-get', 'install', 'git')],
    '/opt/spwn/spwn-supervise',
).replaceAll('%%', '%');

// value: a Mac whose osascript answers the dialog as given.
function mac(answer: Ran): Recorded {
    return new Recorded({ '/usr/bin/osascript': () => answer });
}

function said(command: Command | undefined): readonly string[] {
    return [command?.program ?? '', ...(command?.args ?? [])];
}

describe('asked', () => {
    test('the owner is asked the question whole, as a word of the dialog and never of its script, and what he typed is answered as he typed it', async () => {
        // Given - a Mac whose owner types a password that ends with a space, and allows
        const programs = mac({ errors: '', exit: 0, output: 'correct horse \n' });

        // When - the question of a plan is asked
        const answer = await asked(programs, context, one);

        // Then - one osascript by its absolute path, the question its last word and no word of the script, an empty environment; the answer is the line typed
        const [ran, ...more] = programs.asked();
        const [program, flag, script, word, ...rest] = said(ran);
        expect([program, flag, word, rest, more, ran?.env, answer]).toStrictEqual([
            '/usr/bin/osascript',
            '-e',
            one,
            [],
            [],
            [],
            'correct horse ',
        ]);
        expect([
            script?.includes('install git'),
            script?.includes('with hidden answer'),
            script?.includes(`giving up after ${String(patience)}`),
            script?.includes('display dialog (item 1 of argv)'),
        ]).toStrictEqual([false, true, true, true]);
    });

    test.each([
        [
            'the owner who does not allow',
            { errors: 'execution error: User canceled. (-128)', exit: 1, output: '' },
        ],
        [
            'a dialog that could not be drawn',
            { errors: 'no window server', exit: 1, output: 'half' },
        ],
    ] as const)('%s answers nothing', async (_does, answer) => {
        // Given - a Mac whose dialog ends that way
        const programs = mac(answer);

        // When - the question is asked
        const told = await asked(programs, context, one);

        // Then - nothing is answered, which sudo reads as no password
        expect(told).toBeUndefined();
    });

    test('a system with no osascript answers nothing, and throws nothing', async () => {
        // Given - a computer that holds no osascript, as any system but a Mac
        const programs = new Recorded({});

        // When - the question is asked
        const told = await asked(programs, context, one);

        // Then - nothing
        expect(told).toBeUndefined();
    });

    test('a word is the question of a plan only when it opens and ends as every question does', () => {
        // Given - the question of a plan, and words that are none

        // Then - the question alone is one; a command, a word of the engine, half a question and an empty word are not
        expect(
            [
                one,
                'internal',
                'Password: ',
                one.trimEnd(),
                `x${one}`,
                '',
                `${one.slice(0, -1)}\0 `,
            ].map((word) => asks(word)),
        ).toStrictEqual([true, false, false, false, false, false, false]);
    });
});
