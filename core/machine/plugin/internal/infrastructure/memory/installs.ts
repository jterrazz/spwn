import { unmade } from '../../../../../engine/host/told.ts';
import { byBytes, marshal } from '../../../../../kernel/call/json.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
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

// value: a record as the memory keeps it, its fields in the order the oracle writes them, and `begun` written only
// while the record is begun.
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
            ...(install.runs === undefined ? {} : { runs: install.runs }),
            ...(install.before === undefined ? {} : { before: install.before }),
            ...(install.receipts === undefined ? {} : { receipts: install.receipts }),
            ...(install.elsewhere === undefined ? {} : { elsewhere: install.elsewhere }),
            ...(install.versions === undefined || install.versions.length === 0
                ? {}
                : { versions: install.versions }),
            ...(install.removal === undefined ? {} : { removal: install.removal }),
            ...(install.sign === undefined ? {} : { sign: install.sign }),
            ...(install.begun === true ? { begun: true } : {}),
        }),
    );
}

// value: the creation of the machine a key of the store is about: what follows its first ` on `.
export function aboutInstall(kept: string): string {
    return parted(kept)[1];
}

// value: the creation of the machine a word names, as the machines' records say it.
export type Born = (context: Context, machine: string) => Promise<string>;

// value: the install records, one document of the engine's memory each, keyed `<plugin> on <creation>` by the creation
// of their machine (plan amendment 206), which the document names too; a record is read back as the machine of the
// word that asked it, so nothing above the memory meets a creation. With no creation handed, the word is the key.
// invariant: a machine made again under its name reads none of the records of the one deleted, whose creation was
// another.
export function installs(book: Book<Install>, born?: Born): Records {
    const creationOf = async (context: Context, machine: string): Promise<string> =>
        machine === unmade ? machine : ((await born?.(context, machine)) ?? machine);
    return {
        forget: async (context, machine, plugin) => {
            await book.delete(context, key(await creationOf(context, machine), plugin));
        },
        // invariant: every record of the machine, the damaged ones named by their key, which a listing of the book
        // skips.
        of: async (context, machine) => {
            const creation = await creationOf(context, machine);
            const [entries, damaged] = await book.list(context);
            return [
                entries
                    .filter((entry) => aboutInstall(entry.key) === creation)
                    .map((entry) => ({ ...entry.document, machine })),
                damaged.filter((broken) => parted(broken)[1] === creation),
            ];
        },
        // invariant: a record is judged whole, then written in one atomic step over the one it replaces.
        put: async (context, install) => {
            const creation = await creationOf(context, install.machine);
            await book.put(
                context,
                key(creation, install.plugin),
                written({ ...install, machine: creation }),
            );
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
