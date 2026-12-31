import { bind, bindPlan } from '@spwn/core/kernel/call/call';
import { wire } from '@spwn/core/kernel/schema/schema';
import { initOf, unnamed } from '@spwn/core/machine/setup/contract/setup';
import { afterEach, describe, expect, test } from 'vitest';

import { answering, homeOf, left, seatIn } from '../__setup__/device.ts';

afterEach(left);

// value: the calls the commands below reach, each by its name, its inputs, and what it waits for: the name one input
// gives, a word of its own, or a yes when it says neither.
const waiting = [
    { inputs: ['rule'], name: 'rules.disable' },
    { inputs: ['name'], name: 'devices.link' },
    { inputs: ['device'], name: 'devices.forget', names: 'device' },
    { inputs: ['name'], name: 'machines.delete', names: 'name' },
    { inputs: ['machine', 'plugin'], name: 'storage.erase', names: 'plugin' },
    { inputs: ['machine', 'port', 'to'], name: 'ports.share', word: 'public' },
] as const;

// value: how much of what is struck ahead is waited for: a terminal shows no more than its queue holds, and one
// of a Mac holds 1024 characters of what it shows, each end of a line being two.
const held = 500;

// value: every way a command waits for a word at a terminal: the command, the name its question ends with, and the
// answer that runs it; then the one that asks for a name to keep, and runs nothing by it.
const waits = [
    ['rules disable difference', 'answer', 'yes'],
    ['devices link mini', 'answer', 'yes'],
    ['devices forget phone', 'name', 'phone'],
    ['machines delete dev', 'name', 'dev'],
    ['storage erase npm --on dev', 'name', 'npm'],
    ['ports share 3000 --on dev --to public', 'word', 'public'],
] as const;
const asked = [...waits, ['init', 'name', 'macbook']] as const;

// value: an engine of a home that asks for each word, counts what it ran, and tells `looked` each time it is asked.
function holding(home: string, looked: () => Promise<void>) {
    const ran: string[] = [];
    const sees = async (): Promise<string> => {
        await looked();
        return '';
    };
    const calls = waiting.map(({ inputs, name, ...how }) => {
        const argument = { help: 'what it acts on', how: 'argument' } as const;
        const declaration = {
            answers: wire.document('', {}),
            confirm: () => ({ consequence: 'what it changes' }),
            errors: [],
            example: name,
            inputs: Object.fromEntries(inputs.map((input) => [input, argument])),
            mark: 'confirm',
            name,
            summary: 'A call that waits for its word.',
            ...how,
        } as const;
        const run = async () => {
            ran.push(name);
            return await Promise.resolve({});
        };
        return bind(declaration, run, sees);
    });
    const init = bindPlan(
        initOf,
        async (_context, input) => {
            await looked();
            ran.push(...(input.name === undefined || input.name === '' ? [] : [input.name]));
            return await Promise.reject(unnamed.of(''));
        },
        async () => await Promise.reject(unnamed.of('')),
    );
    return { ran, stop: answering(home, [...calls, init]) };
}

// value: 20 KB of an answer pasted, five times what the queue of a terminal holds on Linux, twenty times on a Mac.
const pasted = (answer: string): string => `${answer}\n`.repeat(20_000 / (answer.length + 1));

// value: a paste as a slow link brings it, 208 characters at a time, so each piece starts with a whole `dev`.
const slowly = (keys: string): readonly string[] => keys.match(/[^]{1,208}/gu) ?? [];

// value: a command typed at a real terminal, the keys struck before its question could show, each piece 5 ms after the
// one before, those struck at the question named, and what the line of its shell says after it, `@` being a terminal
// of another shell where the keys are struck then: how it ended, what it ran, and what the terminal showed.
async function struck(
    command: string,
    ahead: readonly string[],
    [label, answer]: readonly [string, string] = ['', ''],
    by = '',
) {
    const home = homeOf();
    const seat = seatIn(home);
    const at = by.includes('@') ? await seat.lent() : '';
    let coming: Promise<void> | undefined;
    const brought = async (): Promise<void> => {
        const from = performance.now();
        for (const [nth, piece] of ahead.entries()) {
            await Bun.sleep(from + nth * 5 - performance.now());
            seat.struck(piece);
        }
    };
    const engine = holding(home, async () => {
        if (coming === undefined) {
            seat.shown();
            coming = brought();
            await seat.showing((ahead[0] ?? '').slice(0, held).replaceAll('\n', '\r\n'));
        }
    });
    const typed = (at === '' ? seat : seatIn(home)).typed(command, by.replaceAll('@', at));
    if (label !== '') {
        // invariant: the name comes after the start of a line the terminal echoed, when what was struck ahead ended with one.
        await seat.showing(`${label}: `);
        seat.struck(answer);
    }
    const { exit } = await typed;
    await coming;
    engine.stop();
    return { exit, ran: engine.ran, shown: seat.shown() };
}

// value: a command its shell hands another terminal, and does not wait for.
const handed = '< @ > @ 2>&1 & wait %1';

// value: what a person is told once something came before the question of a command that waits for their word.
const told = 'Nothing was asked: something was typed or pasted before the question.';

// invariant: a question is answered by what is typed once it is on the screen, and by a line that is ended. A command
// that waits for a word asks nothing once anything came before that.
describe('ahead', () => {
    test.each([
        ...waits.map(([command, , answer]) => [command, 'its answer', [`${answer}\n`]] as const),
        ...waits.map(
            ([command, , answer]) =>
                [command, 'the start of its answer', [answer.slice(0, -1)]] as const,
        ),
        ...waits.map(
            ([command, , answer]) => [command, '20 KB of its answer', [pasted(answer)]] as const,
        ),
        ...[7500, 9500, 11_500].map((length) => {
            const keys = slowly(`${'x'.repeat(length - 1)}\n${pasted('dev')}`);
            return ['machines delete dev', `${length} characters, then its answer`, keys] as const;
        }),
        ['machines delete dev', '20 KB at a terminal it was handed', [pasted('dev')], handed],
    ] as const)(
        '`%s` asks nothing and runs nothing when what came ahead is %s',
        async (command, _what, keys, by?) => {
            // Given - a person who types or pastes before the question is on the screen
            // When - nobody answers
            const { exit, ran, shown } = await struck(command, keys, undefined, by);

            // Then - the command ends by saying why, and nothing ran
            expect({ exit, ran }).toStrictEqual({ exit: 2, ran: [] });
            expect(shown).toContain(told);
            expect(shown).not.toMatch(/(?:answer|name|word): /u);
        },
    );

    test.each([
        ['the answer', ['laptop\n']],
        ['part of a line', ['zz\nz']],
        ['20 KB', [pasted('laptop')]],
    ])(
        '`init` hears the whole name typed at its question, and nothing of %s struck before',
        async (_what, keys) => {
            // Given - a person who types or pastes before the question is on the screen
            // When - they type the name once the question is there
            const { ran } = await struck('init', keys, ['name', 'macbook\n']);

            // Then - the name it takes is that one
            expect(ran).toStrictEqual(['macbook']);
        },
    );

    test.each(asked)(
        '`%s` hears the answer typed at its question',
        async (command, label, answer) => {
            // Given - a person who waits for the question
            // When - they type the answer
            const { ran } = await struck(command, [], [label, `${answer}\n`]);

            // Then - it ran once
            expect(ran).toHaveLength(1);
        },
    );

    test.each(asked)(
        '`%s` runs nothing on an answer the end of the input cut, with no Enter',
        async (command, label, answer) => {
            // Given - a person at the question
            // When - they type the answer, then Control-D twice
            const { exit, ran } = await struck(command, [], [label, `${answer}\u0004\u0004`]);

            // Then - it ends refused, and nothing ran
            expect({ exit, ran }).toStrictEqual({ exit: 2, ran: [] });
        },
    );

    test.each([
        ['handed a terminal that does not control it', handed, 'dev\n'],
        ['stopped by Control-Z at its question, then brought back', '; fg', '\u001Adev\n'],
        [
            'left behind its shell, then brought back',
            '& until ps -o state= -p $! | grep -q T; do sleep 0.1; done; fg',
            'dev\n',
        ],
    ])('a command %s hears the answer typed there', async (_what, by, keys) => {
        // Given - a command its shell does not only wait for
        // When - a person types the answer at the question
        const { exit, ran, shown } = await struck('machines delete dev', [], ['name', keys], by);

        // Then - it ran once, and they saw what they typed
        expect({ exit, ran }).toStrictEqual({ exit: 0, ran: ['machines.delete'] });
        expect(shown).toContain('dev\r\n');
    });

    test.each([
        ['an answer', 'name: ', 'dev\n', 0],
        ['a refusal', '', 'dev\n', 2],
        ['Control-C', 'name: ', '\u0003', 130],
        ['SIGTERM', 'name: ', 'SIGTERM', 143],
    ])('a terminal keeps its settings after %s', async (_what, label, by, exit) => {
        // Given - a command alone at its terminal, with no shell to put its settings right
        const home = homeOf();
        const engine = holding(home, async () => {
            await Promise.resolve();
        });
        const seat = seatIn(home, 'machines delete dev');
        const before = seat.settings();

        // When - it ends, at its question or before
        await seat.showing(label);
        const ended = await seat.ended(by);
        engine.stop();

        // Then - the settings are those the terminal had
        expect([ended, seat.settings()]).toStrictEqual([exit, before]);
    });
});
