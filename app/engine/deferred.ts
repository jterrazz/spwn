import type { Operation } from '@spwn/core/engine/engine/contract/operations';

// value: the memory's store `engine.operations`, as the registry reads and writes it: every operation it keeps, one
// written whole by its id, and one let go by its id.
export type Kept = {
    readonly all: () => Promise<readonly Operation[]>;
    readonly drop: (id: string) => Promise<void>;
    readonly put: (operation: Operation) => Promise<void>;
};

// value: a store read through what `read` answers when it is asked, none reading nothing and keeping nothing: the
// memory's store, handed once the composition gave the memory.
export function deferred(read: () => Kept | undefined): Kept {
    return {
        all: async () => (await read()?.all()) ?? [],
        drop: async (id) => {
            await read()?.drop(id);
        },
        put: async (one) => {
            await read()?.put(one);
        },
    };
}
