import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Looks, Ports } from './inheritance.ts';

// value: what one read of the levels asks of the machines, each once however many settings are read: the creation of a
// machine, and every value kept for it.
// invariant: it is made for one read and dropped with it. An act and its plan are never handed it: they read each value
// as it stands at their turn. A look that failed fails each row of its machine, and no other's.
export function once(context: Context, { born, choices, settings }: Ports): Looks {
    const births = new Map<string, Promise<string>>();
    const values = new Map<string, Promise<ReadonlyMap<string, string>>>();
    return {
        born: async (_context, machine) => {
            const asked = births.get(machine) ?? born(context, machine);
            births.set(machine, asked);
            return await asked;
        },
        choices,
        settings: {
            kept: async (machine, name) => {
                const asked = values.get(machine) ?? settings.all(machine);
                values.set(machine, asked);
                const all = await asked;
                const value = all.get(name);
                return value === undefined ? ['', false] : [value, true];
            },
        },
    };
}
