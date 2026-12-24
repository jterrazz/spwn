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

// value: every way a command asks at a terminal: the command, the name its question ends with, and the answer that
// runs it.
const asked = [
    ['rules disable difference', 'answer', 'yes'],
    ['devices link mini', 'answer', 'yes'],
    ['devices forget phone', 'name', 'phone'],
    ['machines delete dev', 'name', 'dev'],
    ['storage erase npm --on dev', 'name', 'npm'],
    ['ports share 3000 --on dev --to public', 'word', 'public'],
    ['init', 'name', 'macbook'],
] as const;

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

// value: a command typed at a real terminal, the keys struck before its question shows, the terminal having taken them,
// and those struck at the question: how it ended, and what it ran.
async function struck(command: string, label: string, keys: readonly [string, string]) {
    const [before, after] = keys;
    const home = homeOf();
    const seat = seatIn(home);
    let ahead = before;
    const engine = holding(home, async () => {
        if (ahead !== '') {
            const keyed = ahead;
            ahead = '';
            seat.shown();
            seat.struck(keyed);
            await seat.showing(keyed.slice(0, held).replaceAll('\n', '\r\n'));
        }
    });
    const typed = seat.typed(command, '');
    // invariant: the name comes after the start of a line the terminal echoed, when what was struck ahead ended with one.
    await seat.showing(`${label}: `);
    seat.struck(after);
    const { exit } = await typed;
    engine.stop();
    return { exit, ran: engine.ran, taken: ahead === '' };
}

// invariant: a question is answered by what is typed once it is on the screen, and by a line that is ended.
describe('ahead', () => {
    test.each(asked)(
        '`%s` runs nothing on the answer struck before its question showed',
        async (command, label, answer) => {
            // Given - a person who types the answer ahead, before the question is on the screen
            // When - they only press Enter at the question
            const told = await struck(command, label, [`${answer}\n`, '\n']);

            // Then - it was asked, and nothing ran
            expect(told).toStrictEqual({ exit: 2, ran: [], taken: true });
        },
    );

    test.each(asked)(
        '`%s` joins no key struck before its question to those struck after',
        async (command, label, answer) => {
            // Given - a person who strikes all but the last key of the answer ahead, and no Enter
            // When - they strike the last one at the question
            const keys = [answer.slice(0, -1), `${answer.slice(-1)}\n`] as const;
            const told = await struck(command, label, keys);

            // Then - the last key alone is no answer; a name of one letter is one, for the Mac that has none
            const ran = command === 'init' ? [answer.slice(-1)] : [];
            expect([told.ran, told.taken]).toStrictEqual([ran, true]);
        },
    );

    test.each(asked)(
        '`%s` hears the whole answer typed at its question, whatever was struck before',
        async (command, label, answer) => {
            // Given - a person who strikes something else ahead
            // When - they type the answer once the question is there
            const told = await struck(command, label, ['zz\nz', `${answer}\n`]);

            // Then - it ran once, and the name it takes is the whole one
            const name = command === 'init' ? answer : told.ran[0];
            expect([told.ran, told.taken]).toStrictEqual([[name], true]);
        },
    );

    test.each(asked)(
        '`%s` runs nothing on an answer the end of the input cut, with no Enter',
        async (command, label, answer) => {
            // Given - a person at the question
            // When - they type the answer, then Control-D twice
            const told = await struck(command, label, ['', `${answer}\u0004\u0004`]);

            // Then - it ends refused, and nothing ran
            expect(told).toStrictEqual({ exit: 2, ran: [], taken: true });
        },
    );

    // value: a paste of 20 KB, five times what the queue of a terminal holds on Linux, twenty times on a Mac.
    test.each(asked)(
        '`%s` runs nothing on 20 KB of answers pasted before its question showed',
        async (command, label, answer) => {
            // Given - a person who pastes lines of the answer ahead, more than the terminal holds at once
            const paste = `${answer}\n`.repeat(Math.ceil(20_000 / (answer.length + 1)));

            // When - they only press Enter at the question
            const told = await struck(command, label, [paste, '\n']);

            // Then - it was asked, and nothing ran
            expect(told).toStrictEqual({ exit: 2, ran: [], taken: true });
        },
    );
});
