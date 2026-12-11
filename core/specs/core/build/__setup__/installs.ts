import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Fleet } from '../../__setup__/machines.ts';

const decoder = new TextDecoder();

// value: the store of the records of the plugins installed on each machine.
const installs = 'plugins.installs';

// value: the record of the plugins installed on a machine, as the memory keeps it, under its creation (plan amendment
// 206): its id, an `@`, then when it was made.
export async function installed(on: Fleet, machine: string): Promise<string> {
    const rows = await on.rows();
    const row = rows.find(
        (one) => one.store === installs && one.key.startsWith(`tool on ${machine}@`),
    );
    return row === undefined ? '' : decoder.decode(row.document);
}

// value: every record of the plugins installed that the bricks write through the shelf of a proof from now on, put or
// amended, `<key>: <document>` as it was written.
export function recordedOf(on: Fleet): readonly string[] {
    const seen: string[] = [];
    const { shelf } = on;
    const [putting, amending] = [shelf.put.bind(shelf), shelf.amend.bind(shelf)];
    const kept = (store: string, key: string, document: Uint8Array): Uint8Array => {
        if (store === installs) {
            seen.push(`${key}: ${decoder.decode(document)}`);
        }
        return document;
    };
    Object.assign(shelf, {
        amend: async (
            context: Context,
            store: string,
            key: string,
            change: (current: Uint8Array, found: boolean) => Uint8Array,
        ): Promise<void> => {
            await amending(context, store, key, (current, found) =>
                kept(store, key, change(current, found)),
            );
        },
        put: async (context: Context, store: string, key: string, document: Uint8Array) => {
            await putting(context, store, key, kept(store, key, document));
        },
    });
    return seen;
}
