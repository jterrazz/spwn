import { bind } from '@spwn/core/kernel/call/call';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { changed, shownOf, unchanged } from '@spwn/core/kernel/confirmation/known';
import { wire } from '@spwn/core/kernel/schema/schema';
import { afterEach, describe, expect, test } from 'vitest';

import { answering, homeOf, left, seatIn } from '../__setup__/device.ts';

afterEach(left);

const command = 'rules disable difference';
const question = 'Continue? Type yes, or nothing to leave it as it is.\r\nanswer: ';

// value: a call that waits for a yes, by the words of one the program has.
const disable = {
    answers: wire.document('', { on: wire.bool() }),
    confirm: () => ({ consequence: 'turns off this rule' }),
    errors: [changed],
    example: `${command} --yes`,
    inputs: { rule: { help: 'the rule', how: 'argument' } },
    mark: 'confirm',
    name: 'rules.disable',
    summary: 'Turn off a rule by id.',
} as const;

// value: an engine of a home whose rule is read as each of `marks`, one read after the other, and the mark each run was
// given.
function holding(home: string, marks: string[]) {
    const ran: string[] = [];
    const next = (): string => marks.shift() ?? 'seen-1';
    const run = async (context: Context) => {
        unchanged(context, 'the rule, which is another now', next());
        ran.push(shownOf(context));
        return await Promise.resolve({ on: false });
    };
    const handler = bind(disable, run, async () => await Promise.resolve({ seen: next() }));
    return { ran, stop: answering(home, [handler]) };
}

// value: the command typed at a real terminal, and the line struck at its question.
async function struckAt(line: string, marks: string[] = []) {
    const home = homeOf();
    const engine = holding(home, marks);
    const seat = seatIn(home);
    const typed = seat.typed(command, '');
    const before = await seat.showing(question);
    seat.struck(`${line}\n`);
    const { exit } = await typed;
    const shown = `${before}${seat.shown()}`;
    engine.stop();
    return { asked: shown.split(question).length - 1, exit, ran: engine.ran, shown };
}

describe('yes', () => {
    test.each([
        ['yes', 0, ['seen-1']],
        ['', 2, []],
        ['no', 2, []],
    ])('a rule turned off asks for a yes in place, answered by "%s"', async (line, exit, ran) => {
        // Given - an engine that waits for a yes, and a person at a terminal
        // When - the command is typed, then that line
        const told = await struckAt(line);

        // Then - one question, and only a yes runs it, with the mark of what was read
        expect([told.exit, told.asked, told.ran]).toStrictEqual([exit, 1, ran]);
    });

    test('a rule that changed before the yes stays as it is, and is said as it is now', async () => {
        // Given - an engine whose rule, read twice before its question, is another by the time the yes comes
        // When - yes is typed
        const told = await struckAt('yes', ['seen-1', 'seen-1', 'seen-2', 'seen-2']);

        // Then - nothing ran, after one question
        expect([told.exit, told.asked, told.ran]).toStrictEqual([2, 1, []]);
        expect(told.shown).toContain('the rule, which is another now');
    });

    test('with nobody to read it, nothing is asked and --yes is named', async () => {
        // Given - the same engine, and a command whose words are kept by a program
        const home = homeOf();
        const engine = holding(home, []);
        const seat = seatIn(home);

        // When - it is typed
        const told = await seat.typed(command, undefined);
        const said = `${told.err}${told.out}${seat.shown()}`;
        engine.stop();

        // Then - it is refused by the words it always had
        expect([told.exit, said.includes('Continue?'), engine.ran]).toStrictEqual([2, false, []]);
        expect(said).toContain('--yes');
    });
});
