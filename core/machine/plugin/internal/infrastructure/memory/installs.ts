import { byBytes, marshal } from '../../../../../kernel/call/json.ts';
import type { Book, Carry } from '../../../../../kernel/record/record.ts';
import type { Install } from '../../../contract/documents.ts';
import { installDocument } from '../../../contract/documents.ts';
import type { Records } from '../../application/gateway/gateway.ts';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// value: the key of a record, `<plugin> on <machine>`: a Library name holds no space, so the first ` on ` parts it.
const on = ' on ';

function key(machine: string, plugin: string): string {
    return `${plugin}${on}${machine}`;
}

function parted(kept: string): readonly [plugin: string, machine: string, found: boolean] {
    const at = kept.indexOf(on);
    return at === -1 ? [kept, '', false] : [kept.slice(0, at), kept.slice(at + on.length), true];
}

// value: a record as the memory keeps it, its fields in the order the oracle writes them, the body left out for none,
// and `begun` written only while the record is begun.
function written(install: Install): Uint8Array {
    return encoder.encode(
        marshal({
            kind: installDocument.kind,
            machine: install.machine,
            plugin: install.plugin,
            way: install.way,
            names: install.names,
            added: install.added,
            source: install.source,
            ...(install.body === undefined || install.body === '' ? {} : { body: install.body }),
            ...(install.begun === true ? { begun: true } : {}),
        }),
    );
}

// value: the install records, one document of the engine's memory each, keyed `<plugin> on <machine>`.
export function installs(book: Book<Install>): Records {
    return {
        forget: async (context, machine, plugin) => {
            await book.delete(context, key(machine, plugin));
        },
        // invariant: every record of the machine, the damaged ones named by their key, which a listing of the book
        // skips.
        of: async (context, machine) => {
            const [entries, damaged] = await book.list(context);
            return [
                entries.map((entry) => entry.document).filter((one) => one.machine === machine),
                damaged.filter((broken) => parted(broken)[1] === machine),
            ];
        },
        // invariant: a record is judged whole, then written in one atomic step over the one it replaces.
        put: async (context, install) => {
            await book.put(context, key(install.machine, install.plugin), written(install));
        },
    };
}

// value: a document's fields with one changed, every key sorted as the oracle's `json.Marshal` of a map sorts them.
function renamed(document: Uint8Array, to: string): Uint8Array | undefined {
    let fields: unknown;
    try {
        fields = JSON.parse(decoder.decode(document));
    } catch {
        return undefined;
    }
    if (typeof fields !== 'object' || fields === null || Array.isArray(fields)) {
        return undefined;
    }
    const next: readonly (readonly [string, unknown])[] = [
        ...Object.entries(fields).filter(([field]) => field !== 'machine'),
        ['machine', to],
    ];
    const sorted = next.toSorted(([a], [b]) => byBytes(a, b));
    return encoder.encode(marshal(Object.fromEntries(sorted)));
}

// invariant: a machine renamed takes every record of its installs, each under the key of its plugin on the new name,
// the machine its document names rewritten; a record damaged past reading moves by its key alone, its bytes as they
// were, so a machine that takes the old name later inherits none of them.
export function carried(store: string): Carry {
    return (from, to) => ({
        row: (kept, document) => {
            const [plugin, machine, found] = parted(kept);
            if (!found || machine !== from) {
                return [kept, document, false];
            }
            return [key(to, plugin), renamed(document, to) ?? document, true];
        },
        store,
    });
}
