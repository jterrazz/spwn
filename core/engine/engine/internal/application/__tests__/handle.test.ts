import { example } from '@spwn/extensions/example';

import type { Extension } from '../../../../../extension/extension.ts';
import { thisMac } from '../../../../../extension/machine.ts';
import type { Home, Machine } from '../../../../../extension/machine.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import type { Files } from '../../../../system/contract/files.ts';
import type { Histories, Place } from '../gateway/histories.ts';
import { handle, homedOf, noFleet } from '../handle.ts';
import { openSwitches, Switches } from '../switches.ts';

function key(at: Place): string {
    return `${at.history}/${at.machine}`;
}

// value: the door of a home of the proofs, which is never opened.
async function files(): Promise<Files> {
    return await Promise.reject(new Error('the door of the proof opens nothing'));
}

// value: histories held in memory, each machine's documents by the store of the history and the machine.
function heldHistories(): Histories {
    const held = new Map<string, readonly string[]>();
    return {
        append: async (_context, at, document) => {
            held.set(key(at), [...(held.get(key(at)) ?? []), document]);
            await Promise.resolve();
        },
        read: async (_context, at) => await Promise.resolve(held.get(key(at)) ?? []),
    };
}

// value: the engine's own handle of a part on a machine, over the histories and the home given.
function handed(given: {
    readonly histories: Histories;
    readonly homed: (() => Promise<Home>) | undefined;
    readonly machine: string;
    readonly of: Extension;
}): Machine {
    const switches = new Switches({
        book: () => openSwitches(inProcess()),
        declared: async () => await Promise.resolve(['', '', false] as const),
        locate: noFleet.locate,
        names: [],
        opted: [],
    });
    return handle({ ...given, fleet: noFleet, process: 0, switches, values: new Map() });
}

// value: what asking a machine's home through the engine's own handle was refused with, and how many times the home
// of This Mac was opened.
async function asked(machine: string): Promise<readonly [string, number]> {
    let opened = 0;
    const homed = async (): Promise<Home> => {
        opened += 1;
        return await Promise.reject(new Error('the home of the proof opens nothing'));
    };
    const machined = handed({ histories: heldHistories(), homed, machine, of: example() });
    try {
        await machined.home(background());
        return ['', opened];
    } catch (error) {
        return [error instanceof Error ? error.message : String(error), opened];
    }
}

// value: a part of the proofs named `name` that keeps one history, `notes`.
function noting(name: string): Extension {
    return {
        histories: [{ description: 'The notes a part took.', keeps: 5, name: 'notes' }],
        name,
        summary: 'A part of the proofs that keeps notes.',
    };
}

describe('handle', () => {
    test('the engine hands the home of This Mac alone, below any scope of the API', async () => {
        // Given - the engine's own handle on dev and on This Mac, over a home that is handed

        // When - each asks its home
        const [dev, devOpened] = await asked('dev');
        const [, macOpened] = await asked(thisMac);

        // Then - dev is refused and the home is never opened for it; This Mac's is opened
        expect(dev.startsWith('extension.no-home: dev')).toBe(true);
        expect([devOpened, macOpened]).toStrictEqual([0, 1]);
    });

    test('a history of one part is never read by another that declares a history of the same name', async () => {
        // Given - two parts that each keep a history named notes, on the same machine, over the same histories
        const histories = heldHistories();
        const first = handed({ histories, homed: undefined, machine: 'dev', of: noting('first') });
        const second = handed({
            histories,
            homed: undefined,
            machine: 'dev',
            of: noting('second'),
        });

        // When - the first remembers a note, and each reads its notes
        await first.remember(background(), 'notes', '{"n":1}');
        const read = [
            await first.history(background(), 'notes'),
            await second.history(background(), 'notes'),
        ];

        // Then - the note is the first part's alone
        expect(read).toStrictEqual([['{"n":1}'], []]);
    });

    test('a home that is no whole path is handed to no part', () => {
        // Given - homes by their paths, the door on each never opened

        // When - the engine judges each
        const homes = ['/Users/owner', 'Users/owner', '/Users/../owner', '/Users//owner', ''].map(
            (path) => homedOf({ files, path }) !== undefined,
        );

        // Then - the absolute and clean path alone is handed
        expect(homes).toStrictEqual([true, false, false, false, false]);
    });
});
