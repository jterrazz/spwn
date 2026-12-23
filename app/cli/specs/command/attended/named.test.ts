import { bind, bindPlan, field } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { namedOf, typedOf } from '@spwn/core/kernel/confirmation/confirmation';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { asksPerson, itself, recognised, shownOf } from '@spwn/core/kernel/confirmation/known';
import { wire } from '@spwn/core/kernel/schema/schema';
import {
    build as buildImage,
    remove as removeImage,
    update as updateImage,
} from '@spwn/core/machine/image/contract/images';
import { unproved as doubtfulImage } from '@spwn/core/machine/image/contract/modes';
import { strange, unproved } from '@spwn/core/machine/machine/contract/guests';
import { remove as removeMachine } from '@spwn/core/machine/machine/contract/machines';
import { basename } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';

import { answering, homeOf, left, seatIn } from '../__setup__/device.ts';

afterEach(left);

const ending = ' to confirm, or nothing to leave it as it is.';
const mark = 'doubt:1';

// value: what a person typed, as the call is given it: carried as typed, or already matched with the name.
const wordOf = (context: Context): string => typedOf(context) || namedOf(context);

const doubted = (name: string, seen: string): void => {
    if (name === 'other') {
        throw strange.of(name);
    }
    if (name === 'lab' && seen !== mark) {
        throw unproved.asking('lab: the guest there may not be the one Spwn made', mark);
    }
};

const imageDoubted = (name: string, seen: string): void => {
    if (name === 'build-lab' && seen !== mark) {
        throw doubtfulImage.asking('build-lab: the guest build-lab may not be Spwn’s', mark);
    }
};

// value: an engine of a home that holds the machine dev and the image build-dev, and keeps what each delete it ran was
// given. `lab` is a machine whose guest it doubts, `other` one whose guest is not its own, and `build-lab` an image it
// doubts: each is refused as the real delete refuses it.
function holding(home: string): { readonly ran: string[][]; readonly stop: () => void } {
    const ran: string[][] = [];
    const machine = bindPlan(
        removeMachine,
        async (context, input) => {
            doubted(input.name, shownOf(context));
            ran.push([input.name, wordOf(context), shownOf(context)]);
            return await Promise.resolve({ id: input.name, name: input.name });
        },
        async () => await Promise.resolve({ steps: ['Delete it'], writes: [] }),
        async (context, input) => {
            if (asksPerson(context)) {
                doubted(input.name, '');
            }
            return await Promise.resolve('');
        },
    );
    const known: Handler = {
        invoke: async (context, raw, each) => {
            const by = itself(field(raw, 'name'));
            return await machine.invoke(recognised(context, by), raw, each);
        },
        meta: machine.meta,
    };
    const image = bind(
        removeImage,
        async (context, input) => {
            imageDoubted(input.image, shownOf(context));
            ran.push([input.image, wordOf(context), shownOf(context)]);
            return await Promise.resolve({ name: input.image });
        },
        async (context, input) => {
            if (asksPerson(context)) {
                imageDoubted(input.image, '');
            }
            return await Promise.resolve('');
        },
    );
    const names = wire.list(wire.text());
    const reset = bindPlan(
        {
            answers: wire.document('', { emptied: names }),
            confirm: () => ({ consequence: 'what the program remembers' }),
            errors: [],
            example: 'reset --confirm reset',
            inputs: {
                fresh: { help: 'everything', how: 'switch' },
                record: { help: 'one record', how: 'flag' },
            },
            mark: 'plans',
            name: 'memory.reset',
            summary: 'Empty the memory.',
            word: 'reset',
        },
        async (context) => {
            ran.push(['reset', wordOf(context)]);
            return await Promise.resolve({ emptied: [] });
        },
        async () => await Promise.resolve({ steps: ['Reset it'], writes: [] }),
    );
    const update = bindPlan(
        updateImage,
        async (context, input) => {
            imageDoubted(input.image ?? '', shownOf(context));
            ran.push([input.image ?? '', wordOf(context), shownOf(context)]);
            return await Promise.resolve({ current: [], fetched: [] });
        },
        async () => await Promise.resolve({ steps: ['Make it'], writes: [] }),
    );
    const build = bindPlan(
        buildImage,
        async (context, input) => {
            imageDoubted('build-lab', shownOf(context));
            ran.push([basename(input.machinefile), wordOf(context), shownOf(context)]);
            return await Promise.resolve({ built: [], current: [] });
        },
        async () => await Promise.resolve({ steps: ['Make it'], writes: [] }),
    );
    return { ran, stop: answering(home, [known, image, update, build, reset]) };
}

// value: a command typed at a real terminal, and the line struck at its question: how it ended, what the terminal
// showed, how many times it asked, and what the engine ran.
async function struckAt(words: string, line: string, label = 'name') {
    const home = homeOf();
    const engine = holding(home);
    const seat = seatIn(home);
    const typed = seat.typed(words, '');
    const before = await seat.showing(`${ending}\r\n${label}: `);
    seat.struck(`${line}\n`);
    const { exit } = await typed;
    const shown = `${before}${seat.shown()}`;
    engine.stop();
    return { asked: shown.split(ending).length - 1, exit, ran: engine.ran, shown };
}

// invariant: a person at a terminal is asked the name a delete waits for, once, whatever else it doubts, and nobody else
// is asked anything.
describe('named', () => {
    test.each([
        [
            'machines delete dev',
            'dev',
            'the machine dev, its disk and everything on it',
            ['dev', 'dev', ''],
        ],
        [
            'images delete build-dev',
            'build-dev',
            'what has the name build-dev, with its disk',
            ['build-dev', 'build-dev', ''],
        ],
        [
            'machines delete lab',
            'lab',
            'the guest there may not be the one Spwn made',
            ['lab', 'lab', mark],
        ],
        [
            'images delete build-lab',
            'build-lab',
            'the guest build-lab may not be Spwn’s',
            ['build-lab', 'build-lab', mark],
        ],
        [
            'images update build-lab',
            'build-lab',
            'the guest build-lab may not be Spwn’s',
            ['build-lab', 'build-lab', mark],
        ],
        [
            'images build machines/lab.yaml',
            'build-lab',
            'the guest build-lab may not be Spwn’s',
            ['lab.yaml', 'build-lab', mark],
        ],
        [
            'images delete build-lab --confirm build-lab',
            'build-lab',
            'the guest build-lab may not be Spwn’s',
            ['build-lab', 'build-lab', mark],
        ],
    ] as const)(
        '`%s` says what goes, and the name typed goes on',
        async (words, name, says, ran) => {
            // Given - an engine that holds it, and a person at a terminal
            // When - the command is typed, then the name
            const told = await struckAt(words, name);

            // Then - one question said what goes, and the command ran once, with that name
            expect([told.exit, told.asked, told.ran]).toStrictEqual([0, 1, [ran]]);
            expect(told.shown.split(`Type ${name}${ending}`)[0]?.includes(says)).toBe(true);
        },
    );

    test.each([
        ['machines delete dev', 'lab', 'the name typed'],
        ['machines delete dev', '', 'nothing ran'],
        ['images delete build-dev', 'dev', 'the name typed'],
        ['images delete build-dev', '', 'nothing ran'],
        ['machines delete lab', 'dev', 'the name typed'],
        ['machines delete lab', '', 'it deletes nothing'],
        ['images delete build-lab', 'dev', 'the name typed'],
        ['images delete build-lab', '', 'it deletes nothing'],
    ])('`%s` answered by "%s" deletes nothing and says so', async (words, line, says) => {
        // Given - an engine that holds it, and a person at a terminal
        // When - another name, or none, is typed at the question
        const told = await struckAt(words, line);

        // Then - it ends refused after one question, and nothing ran
        expect([told.exit, told.asked, told.ran]).toStrictEqual([2, 1, []]);
        expect(told.shown.split(ending)[1]?.includes(says)).toBe(true);
    });

    test.each([
        ['reset', 0, [['reset', 'reset']]],
        ['rest', 2, []],
        ['', 2, []],
    ])('`reset` shows its word and asks it, and "%s" is its answer', async (line, exit, ran) => {
        // Given - an engine that waits for the word of a reset, and a person at a terminal

        // When - reset is typed, then that line
        const told = await struckAt('reset', line, 'word');

        // Then - what it takes was said before the question, and only its word runs it
        const [before = '', ...after] = told.shown.split(`Type reset${ending}`);
        expect([told.exit, after.length, told.ran]).toStrictEqual([exit, 1, ran]);
        expect([before.includes('what the program remembers')]).toStrictEqual([true]);
    });

    test('`uninstall`, answered with Spwn closed, asks its word, and another takes nothing away', async () => {
        // Given - a home where Spwn is closed
        const seat = seatIn(homeOf());

        // When - uninstall is typed, then another word
        const typed = seat.typed('uninstall', '');
        const before = await seat.showing('word: ');
        seat.struck('remove\n');
        const { exit } = await typed;

        // Then - it named its word and what goes, and refused the other
        expect([exit, before.includes('Type uninstall to confirm')]).toStrictEqual([2, true]);
        const nothing = seat.shown().includes('nothing ran');
        expect([before.includes('the app of Spwn'), nothing]).toStrictEqual([true, true]);
    });

    test('a guest that is not Spwn’s is refused with no question', async () => {
        // Given - a machine whose guest is another one
        const home = homeOf();
        const engine = holding(home);
        const seat = seatIn(home);

        // When - its delete is typed
        const { exit } = await seat.typed('machines delete other', '');
        const shown = seat.shown();
        engine.stop();

        // Then - no name would let it go, so none is asked
        expect([exit, shown.includes(ending), engine.ran]).toStrictEqual([2, false, []]);
        expect([shown.includes(strange.when)]).toStrictEqual([true]);
    });

    test.each([
        ['machines delete dev', undefined],
        ['machines delete lab', undefined],
        ['images delete build-dev', undefined],
        ['images delete build-lab', undefined],
        ['machines delete dev --json', ''],
        ['images delete build-lab --json', ''],
    ])('`%s` with nobody to read it asks nothing and names --confirm', async (words, to) => {
        // Given - the same engine, and a command whose words go to a file, or are read by a program
        const home = homeOf();
        const engine = holding(home);
        const seat = seatIn(home);

        // When - it is typed
        const told = await seat.typed(words, to);
        const said = `${told.err}${told.out}${seat.shown()}`;
        engine.stop();

        // Then - it is refused by the words it always had
        expect([told.exit, said.includes(ending), engine.ran]).toStrictEqual([2, false, []]);
        expect([
            said.includes('--confirm and that name'),
            said.includes('may not be'),
        ]).toStrictEqual([true, false]);
    });
});
