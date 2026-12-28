import { markedBy } from '../../../kernel/secret/mark.ts';
import type { Entry, Machine } from '../../machine.ts';

async function refused(): Promise<never> {
    throw new Error('the machine in memory reaches nothing else');
}

// value: the mark of an input, by a key every proof shares.
export const mark = markedBy(() => new Uint8Array(32));

// value: a machine a handler is called for, in memory: its entries by kind, the values of its section, and the
// histories it is told to remember, each kept whole; every other reach of the handle is refused.
export function machineOf(
    given: {
        readonly configuration?: ReadonlyMap<string, string>;
        readonly entries?: ReadonlyMap<string, readonly Entry[]>;
        readonly name?: string;
    } = {},
): Machine {
    const histories = new Map<string, string[]>();
    return {
        address: async () => await Promise.resolve(''),
        configuration: () => given.configuration ?? new Map(),
        engine: () => 0,
        entries: async (_context, kind) => [...(given.entries?.get(kind) ?? [])],
        facts: () => ({ arch: '', distro: '', like: [], role: 'guest', system: '', version: '' }),
        guest: () => true,
        history: async (_context, history) => [...(histories.get(history) ?? [])],
        home: refused,
        installed: refused,
        installedEach: refused,
        mark,
        name: () => given.name ?? 'dev',
        now: () => '1970-01-01T00:00:00.000Z',
        read: refused,
        readEach: refused,
        remember: async (_context, history, document) => {
            histories.set(history, [...(histories.get(history) ?? []), document]);
        },
        remove: refused,
        root: refused,
        run: refused,
        runGiven: refused,
        turn: refused,
        fileNaming: refused,
        turnedHere: refused,
        upheld: refused,
        turnedOn: async () => true,
    };
}
