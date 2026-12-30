import { parse } from '@spwn/core/kernel/command/words';
import { needed } from '@spwn/core/kernel/confirmation/confirmation';
import { background } from '@spwn/core/kernel/confirmation/context';
import { changed, shownOf } from '@spwn/core/kernel/confirmation/known';
import type { Mode } from '@spwn/core/kernel/failure/mode';
import { describe, expect, test } from 'vitest';

import { Run } from '../../../application/command/run.ts';
import type { Engine } from '../../../application/gateway/engine.ts';
import { pipe } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { drawn, sayings } from '../__setup__/run.ts';
import { Person } from '../__setup__/seat.adapter.ts';

const QUESTION = 'the job backup, answer: Continue? Type yes, or nothing to leave it as it is.';
const remove = ['automations', 'remove', 'backup'];
const agreed = [...remove, '--yes', 'seen-1'];

// value: an engine that asks for a yes to what it marks `seen-1`, and what each asking held, its mark last. `stands` is
// what refuses even a yes.
function marking(asked: string[][], stands?: Mode): Engine {
    return {
        ask: async (context, words) => {
            asked.push([...words, shownOf(context)]);
            await Promise.resolve();
            const [, options] = parse(words, new Set(['yes']));
            if (!options.has('yes')) {
                throw needed.asking('the job backup', 'seen-1');
            }
            if (stands !== undefined) {
                throw stands.asking('the job backup, which now runs other', 'seen-2');
            }
        },
    };
}

async function typed(
    who: { readonly answer: string; readonly here: boolean },
    words: readonly string[],
    stands?: Mode,
) {
    const asked: string[][] = [];
    const person = new Person(who);
    const { data, drawn: out, errors } = drawn(sayings(), pipe);
    const engine = marking(asked, stands);
    const run = new Run({ data, drawn: out, engine, seat: person });
    const exit = await run.do(background(), words);
    return { asked, exit, person: person.asked, said: errors.said };
}

describe('yes', () => {
    test.each([
        ['yes', 0, [agreed]],
        ['YES', 0, [agreed]],
        ['', 2, []],
        ['y', 2, []],
        ['no', 2, []],
    ])('a call that waits for a yes asks it once, answered by "%s"', async (answer, exit, then) => {
        // Given - a person at a terminal, and an engine that waits for a yes
        // When - a job is removed with no --yes
        const told = await typed({ answer, here: true }, remove);

        // Then - what goes was in the one question, read for a person about to answer, and only a whole yes goes on, with its mark
        expect([told.exit, told.person]).toStrictEqual([exit, [QUESTION]]);
        expect(told.asked).toStrictEqual([[...remove, ''], [...remove, 'asking'], ...then]);
    });

    test.each([
        ['nobody at the terminal', false, remove],
        ['--json', true, [...remove, '--json']],
        ['--plan', true, [...remove, '--plan']],
    ])('with %s nothing is asked, and --yes is named', async (_what, here, words) => {
        // Given - an answer that would be yes, were it asked
        // When - the job is removed
        const told = await typed({ answer: 'yes', here }, words);

        // Then - it is refused as it always was
        expect([told.exit, told.person, told.asked.length]).toStrictEqual([2, [], 1]);
    });

    test('a --yes already given is asked nothing', async () => {
        // Given - a command that gives its yes, as a script does
        // When - it is typed at a terminal
        const told = await typed({ answer: '', here: true }, [...remove, '--yes']);

        // Then - it ran once, with no mark
        expect([told.exit, told.person, told.asked]).toStrictEqual([
            0,
            [],
            [[...remove, '--yes', '']],
        ]);
    });

    test('a job that changed while its question was open runs nothing, and says what is there now', async () => {
        // Given - an engine whose job is another one by the time the yes comes
        // When - yes is typed
        const told = await typed({ answer: 'yes', here: true }, remove, changed);

        // Then - it ends refused after one question, with the new one said
        expect([told.exit, told.person.length, told.asked.length]).toStrictEqual([2, 1, 3]);
        expect(told.said).toContain('the job backup, which now runs other');
    });

    test('the yes stands before the words of a program, never among them', async () => {
        // Given - a command that ends in words of its own
        const words = ['machines', 'run', 'dev', '--', 'ls', '-l'];

        // When - yes is typed
        const told = await typed({ answer: 'yes', here: true }, words);

        // Then - it is an option of the command
        expect(told.asked[2]).toStrictEqual([
            'machines',
            'run',
            'dev',
            '--yes',
            '--',
            'ls',
            '-l',
            'seen-1',
        ]);
    });

    test.each(['--plan', '--yes', '--yes=always'])(
        'the other program owns %s and the person still has to answer',
        async (word) => {
            // Given - the command after the separator takes an option Spwn also knows
            const before = ['machines', 'run', 'dev'];
            const after = ['--', 'tool', word];
            const told = await typed({ answer: 'yes', here: true }, [...before, ...after]);

            // Then - the new option belongs to Spwn and every word of the program stays in place
            expect([told.exit, told.person, told.asked.at(-1)]).toStrictEqual([
                0,
                [QUESTION],
                [...before, '--yes', ...after, 'seen-1'],
            ]);
        },
    );
});
