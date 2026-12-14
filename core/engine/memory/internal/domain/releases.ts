import { marshal } from '../../../../kernel/call/json.ts';
import type { Row } from '../../../../kernel/record/record.ts';

// value: the rows of the memory as a step of a release rewrites them, on the one connection, inside the one step that
// brings the memory forward.
export type Rows = {
    readonly all: () => readonly Row[];
    readonly delete: (store: string, key: string) => void;
    readonly list: (store: string) => readonly Row[];
    readonly put: (store: string, key: string, document: Uint8Array) => void;
};

// value: what brings the rows of the release before forward to the shape of this one: a rewrite of documents, a store
// renamed or emptied, over the one table, which never changes.
export type Step = (rows: Rows) => void;

// value: one release the owner was given: its name, the stamp of the shape of its memory, and, for every release after
// the first, the step that brings the memory of the release before it to its own shape.
export type Release = { readonly release: string; readonly stamp: number; readonly step?: Step };

// invariant: the step of `fleet-source` (FLEET-SOURCE), where a shared source may name the clone the owner keeps: a
// source the switch's memory holds names none, and the new shape leaves an absent clone out of its document exactly
// as the switch's wrote it, so every row is brought forward as it is and none is rewritten.

function asTheyAre(rows: Rows): void {
    rows.list('sources.followed');
}

// invariant: the step of `formula` (amendment 187): an install's record only gained the way `formula`, so every record
// of fleet-source's memory reads in the new shape and none is rewritten.

function widened(rows: Rows): void {
    rows.list('plugins.installs');
}

const decoder = new TextDecoder();
const encoder = new TextEncoder();

function isFields(read: unknown): read is Readonly<Record<string, unknown>> {
    return typeof read === 'object' && read !== null && !Array.isArray(read);
}

function fieldsOf(document: Uint8Array): Readonly<Record<string, unknown>> | undefined {
    try {
        const read: unknown = JSON.parse(decoder.decode(document));
        return isFields(read) ? read : undefined;
    } catch {
        return undefined;
    }
}

// invariant: the creation of every machine the memory holds a record of, by its id alone, which formula keyed every
// record by, since a rename writes the name in the machine's record alone: the id, an `@`, then the digits of when
// its record was written; This Mac's own, by its name. A name is never a way in, so a row of a machine deleted is
// never handed to a live machine that took its name.
function creations(rows: Rows): ReadonlyMap<string, string> {
    const born: (readonly [id: string, creation: string])[] = [];
    for (const row of rows.list('machine.machines')) {
        const { id, made } = fieldsOf(row.document) ?? {};
        if (typeof id === 'string' && typeof made === 'string') {
            born.push([id, `${id}@${made.replaceAll(/[^0-9TZ]/gu, '')}`]);
        }
    }
    return new Map([...born, ['This Mac', 'this-mac']]);
}

// value: where a row of a store about machines names its machine, and the key and the document it takes under the
// machine's creation; none for a store about no machine.
function machineOf(
    row: Row,
): undefined | { readonly machine: string; readonly key: (creation: string) => string } {
    if (row.store === 'plugins.installs') {
        const at = row.key.indexOf(' on ');
        return at === -1
            ? undefined
            : {
                  key: (creation) => `${row.key.slice(0, at)} on ${creation}`,
                  machine: row.key.slice(at + ' on '.length),
              };
    }
    if (row.store === 'extensions.switches') {
        const at = row.key.indexOf('/');
        return at === -1
            ? undefined
            : {
                  key: (creation) => `${creation}${row.key.slice(at)}`,
                  machine: row.key.slice(0, at),
              };
    }
    const history = fieldsOf(row.document)?.kind === 'history';
    return row.store === 'engine.facts' || history
        ? { key: (creation) => creation, machine: row.key }
        : undefined;
}

// value: a document of an install with the machine it names written as its creation, every other field as it was.
function bornIn(document: Uint8Array, creation: string): Uint8Array {
    const fields = fieldsOf(document);
    if (fields === undefined) {
        return document;
    }
    return encoder.encode(marshal({ ...fields, machine: creation }));
}

// invariant: the step of `forget-on-delete` (plan amendment 206): every record the memory keeps about a machine, an
// install, a switch, what it said it is, and every history of every part, the Machinefile it follows and applied among
// them, moves from the machine's id to the creation of the machine that bears that id today, so the owner's machines
// keep their records; a row about an id no machine bears any more is a record of a machine deleted, and is forgotten,
// as its delete now forgets it. Every other row is left as it is.
function created(rows: Rows): void {
    const born = creations(rows);
    for (const row of rows.all()) {
        const about = machineOf(row);
        if (about === undefined) {
            continue;
        }
        rows.delete(row.store, row.key);
        const creation = born.get(about.machine);
        if (creation === undefined) {
            continue;
        }
        const document =
            row.store === 'plugins.installs' ? bornIn(row.document, creation) : row.document;
        rows.put(row.store, about.key(creation), document);
    }
}

// invariant: the step of `bench-nat`: a machine's record only gained the network it runs on once locked down, and a
// record that says none reads bridged, as every machine of forget-on-delete's memory was made, so every record reads
// in the new shape as it is and none is rewritten.

function networked(rows: Rows): void {
    rows.list('machine.machines');
}

// invariant: the step of `setup-l1` (SETUP-L1, ADR-021): the managers are named by their keys, so an install's record
// of Homebrew's formulae, which said the way `formula`, now says `brew`, the key of its manager, every other field as
// it was; every other record reads in the new shape as it is, and none is forgotten, so an item stays with the manager
// that installed it.
function keyed(rows: Rows): void {
    for (const row of rows.list('plugins.installs')) {
        const fields = fieldsOf(row.document);
        if (fields?.way === 'formula') {
            rows.put(row.store, row.key, encoder.encode(marshal({ ...fields, way: 'brew' })));
        }
    }
}

// invariant: the step of `unpin` (UNPIN): an install's record no longer says the sum of the body its script ran, so
// a record that held one is written again without it, every other field as it was, and every other record reads in
// the new shape as it is.
function unsummed(rows: Rows): void {
    for (const row of rows.list('plugins.installs')) {
        const fields = fieldsOf(row.document);
        if (fields !== undefined && 'body' in fields) {
            const { body: _body, ...rest } = fields;
            rows.put(row.store, row.key, encoder.encode(marshal(rest)));
        }
    }
}

// value: every release of the program, in the order they were given, each named once and stamped once. The first is
// the switch's, which brings nothing forward, since nothing of the old program is read or kept (decision 029). Until
// the switch ships, its stamp follows the shape of the memory; once it has shipped, a moved shape is a release appended
// with its step, never a stamp rewritten (`make memory-released`).
export const releases: readonly Release[] = [
    { release: 'switch', stamp: 379_964_600 },
    { release: 'fleet-source', stamp: 731_968_855, step: asTheyAre },
    { release: 'formula', stamp: 1_238_457_447, step: widened },
    { release: 'forget-on-delete', stamp: 1_665_863_805, step: created },
    { release: 'bench-nat', stamp: 440_048_404, step: networked },
    { release: 'setup-l1', stamp: 1_300_219_708, step: keyed },
    { release: 'unpin', stamp: 458_718_312, step: unsummed },
];

// value: what a memory says of itself before it is read: the stamp it carries, how many objects its schema holds, and
// whether those are the table of rows alone.
export type Held = { readonly formed: boolean; readonly number: number; readonly objects: number };

// value: what a build does with a memory: open it as it is, make it in a file never given its table, bring it forward
// from an earlier release, or refuse it and leave it as it is.
export type Verdict = 'made' | 'migrated' | 'opened' | 'refused';

// invariant: a build opens a memory of its own stamp over the table of rows alone, and makes one in a file that holds
// nothing; it brings forward a memory of an earlier release only when the build is itself the last release, its stamp
// the ledger's head, and the memory the table of rows alone. Every other memory, of a later release, of a build of
// development, or of another program, is refused.
export function verdict(memory: Held, build: number, ledger: readonly Release[]): Verdict {
    if (memory.number === build && memory.formed) {
        return 'opened';
    }
    if (memory.number === 0 && memory.objects === 0) {
        return 'made';
    }
    const at = ledger.findIndex((one) => one.stamp === memory.number);
    const head = ledger.at(-1);
    const earlier = at !== -1 && at < ledger.length - 1;
    return head?.stamp === build && earlier && memory.formed ? 'migrated' : 'refused';
}

// value: the steps that bring a memory of a release's stamp to the ledger's head, in the order of the releases; none
// for a stamp the ledger does not hold before its head.
export function stepsFrom(from: number, ledger: readonly Release[]): readonly Step[] {
    const at = ledger.findIndex((one) => one.stamp === from);
    if (at === -1) {
        return [];
    }
    return ledger.slice(at + 1).flatMap((one) => (one.step === undefined ? [] : [one.step]));
}

// invariant: a build is released only when its stamp is the ledger's head, so a release whose memory moved and whose
// step was forgotten is never built. The answer is empty when it is, and else says what is owed.
export function released(build: number, ledger: readonly Release[]): string {
    const head = ledger.at(-1);
    if (head?.stamp === build) {
        return '';
    }
    return `the memory of this build is stamped ${String(build)}, and the last release, ${head?.release ?? 'none'}, is stamped ${String(head?.stamp ?? 0)}: append a release to core/engine/memory/internal/domain/releases.ts with this stamp and the step that brings the rows of ${head?.release ?? 'none'} to it; restamp the first release only while the switch has not shipped`;
}
