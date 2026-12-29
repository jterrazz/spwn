import type { Copies } from '../../application/gateway/copies.ts';

// value: copies kept for the life of a fleet that has no shelf.
export function unkept(): Copies {
    const rows = new Map<string, { readonly machine: string; readonly path: string | undefined }>();
    return {
        add: async (_context, machine, id, path) => {
            rows.set(id, { machine, path });
            await Promise.resolve();
        },
        drop: async (_context, machine, id) => {
            if (rows.get(id)?.machine === machine) {
                rows.delete(id);
            }
            await Promise.resolve();
        },
        of: async (_context, machine) => {
            const at = new Map<string, string>();
            const here: string[] = [];
            const others: string[] = [];
            for (const [id, row] of rows) {
                (row.machine === machine ? here : others).push(id);
                if (row.path !== undefined) {
                    at.set(id, row.path);
                }
            }
            return await Promise.resolve({ at, here, others });
        },
    };
}
