import { example } from '@spwn/extensions/example';

import { thisMac } from '../../../../../extension/machine.ts';
import type { Home } from '../../../../../extension/machine.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import type { Histories } from '../gateway/histories.ts';
import { handle, noFleet } from '../handle.ts';
import { openSwitches, Switches } from '../switches.ts';

// value: histories that keep nothing, which no proof of the home reads.
const unkept: Histories = {
    append: async () => {
        await Promise.resolve();
    },
    read: async () => await Promise.resolve([]),
};

// value: what asking a machine's home through the engine's own handle was refused with, and how many times the home
// of This Mac was opened.
async function asked(machine: string): Promise<readonly [string, number]> {
    let opened = 0;
    const homed = async (): Promise<Home> => {
        opened += 1;
        return await Promise.reject(new Error('the home of the proof opens nothing'));
    };
    const switches = new Switches({
        book: () => openSwitches(inProcess()),
        declared: async () => await Promise.resolve(['', '', false] as const),
        locate: noFleet.locate,
        names: [],
        opted: [],
    });
    const handed = handle({
        fleet: noFleet,
        histories: unkept,
        homed,
        machine,
        of: example(),
        process: 0,
        switches,
        values: new Map(),
    });
    try {
        await handed.home(background());
        return ['', opened];
    } catch (error) {
        return [error instanceof Error ? error.message : String(error), opened];
    }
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
});
