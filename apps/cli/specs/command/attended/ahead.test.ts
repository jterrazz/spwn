import { bind, bindPlan } from '@spwn/core/kernel/call/call';
import { wire } from '@spwn/core/kernel/schema/schema';
import { initOf, unnamed } from '@spwn/core/machine/setup/contract/setup';
import { afterEach, describe, expect, test } from 'vitest';

import { alone, answering, homeOf, left, seatIn } from '../__setup__/device.ts';
import type { Seat } from '../__setup__/device.ts';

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
    ['init', 'name', 'laptop'],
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

// value: 20 KB of lines of an answer, of 7 characters each: a whole number of them fills the queue of a terminal, 4095
// characters on Linux and 1022 on a Mac, so what comes in once it was let go starts with the whole answer.
function pasted(answer: string): string {
    const line = `${answer.padEnd(6)}\n`;
    return line.repeat(Math.ceil(20_000 / line.length));
}

// value: where a command asks and is answered, the terminal it is typed at, and the words that hand it the first there.
type Place = { readonly seat: Seat; readonly streams: string; readonly typist: Seat };

// value: the terminal a command is typed at.
async function own(home: string): Promise<Place> {
    const seat = seatIn(home);
    return await Promise.resolve({ seat, streams: '', typist: seat });
}

// value: that terminal once its account opens it by no name, as `su` leaves it to another one.
async function foreign(home: string): Promise<Place> {
    const place = await own(home);
    place.seat.struck('chmod 0 "$(tty)"\n');
    return place;
}

// value: a terminal that does not control the command, handed to it as a script hands one it made.
async function handed(home: string): Promise<Place> {
    const seat = seatIn(home);
    const lent = await seat.lent();
    return { seat, streams: `< '${lent}' > '${lent}' 2>&1`, typist: seatIn(home) };
}

// value: such a terminal, handed to a command its shell does not wait on.
async function behind(home: string): Promise<Place> {
    const place = await handed(home);
    return { ...place, streams: `${place.streams} & wait %1` };
}

// value: every place but its own terminal where a command asks.
const places = [
    ['a terminal of another account', foreign],
    ['a terminal that does not control it', handed],
    ['a terminal that does not control it, behind its shell,', behind],
] as const;

// value: a command typed at a real terminal, the keys struck before its question shows, the terminal having taken them,
// those struck at the question, and those a slow link brings between the two: how it ended, and what it ran.
async function struck(
    command: string,
    label: string,
    keys: readonly [string, string, string?],
    at: (home: string) => Promise<Place> = own,
) {
    const [before, after, slowly = ''] = keys;
    const home = homeOf();
    const { seat, streams, typist } = await at(home);
    let ahead = before;
    let coming = Promise.resolve();
    const engine = holding(home, async () => {
        if (ahead !== '') {
            const keyed = ahead;
            ahead = '';
            seat.shown();
            seat.struck(keyed);
            const echoed = keyed.replaceAll('\u0004', '').slice(0, held);
            await seat.showing(echoed.replaceAll('\n', '\r\n'));
            coming = seat.brought(slowly);
        }
    });
    const typed = typist.typed(command, streams);
    // invariant: the name comes after the start of a line the terminal echoed, when what was struck ahead ended with one.
    await seat.showing(`${label}: `);
    await coming;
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

    test.each(asked)(
        '`%s` runs nothing on 20 KB of answers pasted before its question showed',
        async (command, label, answer) => {
            // Given - a person who pastes lines of the answer ahead, more than the terminal holds at once
            // When - they only press Enter at the question
            const told = await struck(command, label, [pasted(answer), '\n']);

            // Then - it was asked, and nothing ran
            expect(told).toStrictEqual({ exit: 2, ran: [], taken: true });
        },
    );

    test('a command runs nothing on 20 KB of answers pasted after eight Control-D', async () => {
        // Given - a person who strikes the end of the input ahead, eight times, then pastes lines of the answer
        const ahead = `${'\u0004'.repeat(8)}${pasted('dev')}`;

        // When - they only press Enter at the question
        const told = await struck('machines delete dev', 'name', [ahead, '\n']);

        // Then - it was asked, and nothing ran
        expect(told).toStrictEqual({ exit: 2, ran: [], taken: true });
    });

    test('a command runs nothing on answers a slow link brings behind a line longer than the terminal holds', async () => {
        // Given - a person who pastes such a line ahead, then lines of the answer that take half a second to come
        const ahead = `${'x'.repeat(5000)}\n`;

        // When - they only press Enter once all of it came
        const told = await struck('machines delete dev', 'name', [ahead, '\n', pasted('dev')]);

        // Then - it was asked, and nothing ran
        expect(told).toStrictEqual({ exit: 2, ran: [], taken: true });
    });

    test.each(places)(
        'a command asked at %s runs nothing on 20 KB of answers pasted there',
        async (_place, at) => {
            // Given - lines of the answer that come ahead, more than the terminal holds at once
            // When - only Enter comes at the question
            const told = await struck('machines delete dev', 'name', [pasted('dev'), '\n'], at);

            // Then - it was asked there, and nothing ran
            expect(told).toStrictEqual({ exit: 2, ran: [], taken: true });
        },
    );

    test.each(places)('a command asked at %s hears the answer typed there', async (_place, at) => {
        // Given - nothing struck ahead
        // When - the answer comes at the question
        const told = await struck('machines delete dev', 'name', ['', 'dev\n'], at);

        // Then - it ran, and ended
        expect(told).toStrictEqual({ exit: 0, ran: ['machines.delete'], taken: true });
    });

    test('a command no terminal controls is asked at the one it is handed, and leaves it to the next', async () => {
        // Given - a terminal lent to commands that each lead a session of their own
        const home = homeOf();
        const seat = seatIn(home);
        const lent = await seat.lent();
        const engine = holding(home, async () => {
            await Promise.resolve();
        });

        // When - two are started there, one after the other, each answered at its question
        const exits: number[] = [];
        for (const answer of ['dev\n', 'dev\n']) {
            const ended = alone(home, ['machines', 'delete', 'dev'], lent);
            await seat.showing('name: ');
            seat.struck(answer);
            exits.push(await ended);
        }
        engine.stop();

        // Then - both ran
        expect([exits, engine.ran]).toStrictEqual([
            [0, 0],
            ['machines.delete', 'machines.delete'],
        ]);
    });
});
