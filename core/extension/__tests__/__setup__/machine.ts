import type { Entry, Machine } from '../../extension.ts';
import { Released } from '../../extension.ts';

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
    const refused = async (): Promise<never> => {
        throw new Error('the machine in memory reaches nothing else');
    };
    return {
        configuration: () => given.configuration ?? new Map(),
        engine: () => 0,
        entries: async (_context, kind) => [...(given.entries?.get(kind) ?? [])],
        guest: () => true,
        history: async (_context, history) => [...(histories.get(history) ?? [])],
        home: refused,
        installed: refused,
        name: () => given.name ?? 'dev',
        read: refused,
        released: () => new Released(),
        remember: async (_context, history, document) => {
            histories.set(history, [...(histories.get(history) ?? []), document]);
        },
        remove: refused,
        root: refused,
        run: refused,
        turn: refused,
        turnedOn: async () => true,
    };
}
