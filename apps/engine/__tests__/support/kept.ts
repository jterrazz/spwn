import type { Kept } from '../../deferred.ts';
import type { Operation } from '../../registry.ts';

// value: a store of operations held in memory, as the memory's store `engine.operations` holds them, by id.
export function store(): Kept & { readonly rows: Map<string, Operation> } {
    const rows = new Map<string, Operation>();
    return {
        all: async () => await Promise.resolve([...rows.values()]),
        drop: async (id) => {
            rows.delete(id);
            await Promise.resolve();
        },
        put: async (operation) => {
            rows.set(operation.id, operation);
            await Promise.resolve();
        },
        rows,
    };
}
