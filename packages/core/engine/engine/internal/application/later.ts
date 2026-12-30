import { keysOf } from '../../../../kernel/record/record.ts';
import type { Shelf } from '../../../../kernel/record/record.ts';

// value: the shelf of the memory as the machinery is handed it, before the memory is composed: the engine composes the
// memory from what every part declares, so each use reads the shelf as it is then.
export function later(shelf: () => Shelf): Shelf {
    return {
        all: async (context) => await shelf().all(context),
        amend: async (context, name, key, change) => {
            await shelf().amend(context, name, key, change);
        },
        delete: async (context, name, key) => {
            await shelf().delete(context, name, key);
        },
        empty: async (context, ...names) => {
            await shelf().empty(context, ...names);
        },
        get: async (context, name, key) => await shelf().get(context, name, key),
        keys: async (context, name) => await keysOf(shelf(), context, name),
        list: async (context, name) => await shelf().list(context, name),
        put: async (context, name, key, document) => {
            await shelf().put(context, name, key, document);
        },
        rekey: async (context, moves) => {
            await shelf().rekey(context, moves);
        },
    };
}
