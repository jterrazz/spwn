import { marshal } from '@spwn/core/kernel/call/json';

// value: the calls of the memory whose answers name its stores: what a reset emptied, and the rows of a dump.
const naming: ReadonlySet<string> = new Set(['memory.dump', 'memory.reset']);

// value: the call a line asks, empty for a line that is no JSON or names none.
function callOf(line: string): string {
    try {
        const read: unknown = JSON.parse(line);
        return typeof read === 'object' && read !== null && 'call' in read ? String(read.call) : '';
    } catch {
        return '';
    }
}

function answerOf(told: string): Record<string, unknown> | undefined {
    try {
        const read: unknown = JSON.parse(told);
        if (typeof read === 'object' && read !== null && 'answer' in read) {
            const { answer } = read;
            return typeof answer === 'object' && answer !== null
                ? Object.fromEntries(Object.entries(answer))
                : undefined;
        }
    } catch {
        return undefined;
    }
    return undefined;
}

function storeOf(row: unknown): string {
    return typeof row === 'object' && row !== null && 'store' in row ? String(row.store) : '';
}

// value: the stores an answer of the memory names: each one a reset emptied, and the store of each row of a dump.
export function storesOf(line: string, told: string): readonly string[] {
    const answer = naming.has(callOf(line)) ? answerOf(told) : undefined;
    if (answer === undefined) {
        return [];
    }
    const emptied = Array.isArray(answer.emptied) ? answer.emptied.map(String) : [];
    const rows = Array.isArray(answer.rows) ? answer.rows.map(storeOf) : [];
    return [...emptied, ...rows];
}

// invariant: the oracle's answer to a dump or a reset of the memory is read without the stores the port owes, each a
// line `store::<name>` of `untranslated.txt`: an owed store leaves `emptied` and the rows of a dump, and nothing else of
// the answer moves, so every store the port declares is still compared byte for byte. An answer that names no owed
// store is the oracle's as told.
export function owedOut(line: string, told: string, owed: ReadonlySet<string>): string {
    const answer = naming.has(callOf(line)) ? answerOf(told) : undefined;
    if (answer === undefined || !storesOf(line, told).some((store) => owed.has(store))) {
        return told;
    }
    const kept = { ...answer };
    if (Array.isArray(answer.emptied)) {
        kept.emptied = answer.emptied.filter((store) => !owed.has(String(store)));
    }
    if (Array.isArray(answer.rows)) {
        kept.rows = answer.rows.filter((row) => !owed.has(storeOf(row)));
    }
    return `${marshal({ answer: kept })}\n`;
}

// invariant: a store the port owes is one it does not keep: once the port's own dump or reset names it, its line of
// `untranslated.txt` is stale.
export function keptOwed(
    told: readonly { readonly line: string; readonly port: string }[],
    owed: ReadonlySet<string>,
): readonly string[] {
    const named = new Set(told.flatMap((one) => storesOf(one.line, one.port)));
    return [...owed]
        .filter((store) => named.has(store))
        .map((store) => `untranslated.txt owes the store ${store}, and the port keeps it`);
}

// value: the stores whose rows hold what no two runs share, each with the fields of its document that hold it and what
// each is written as: a wall-clock time `<time>`, or an operation's random id `<id>`. A journal line's key begins with
// its time, up to the first `/`; an operation's key is its id whole.
const drawn: ReadonlyMap<
    string,
    { readonly fields: Readonly<Record<string, string>>; readonly key: 'id' | 'time' }
> = new Map([
    [
        'engine.operations',
        { fields: { ended: '<time>', id: '<id>', started: '<time>' }, key: 'id' },
    ],
    ['journal.lines', { fields: { at: '<time>' }, key: 'time' }],
]);

function keyOf(key: string, by: 'id' | 'time'): string {
    if (by === 'id') {
        return '<id>';
    }
    const cut = key.indexOf('/');
    return cut === -1 ? key : `<time>${key.slice(cut)}`;
}

// invariant: a row of a store that holds a time or a random id is read with each written as `drawn` says, in its key
// and in each field its document names, by the field's name and never by the look of the text; any other row is as it
// was.
export function unclockedRow(
    store: string,
    key: string,
    document: string,
): { readonly document: string; readonly key: string } {
    const found = drawn.get(store);
    if (found === undefined) {
        return { document, key };
    }
    const { fields } = found;
    const kept = keyOf(key, found.key);
    try {
        const read: unknown = JSON.parse(document);
        if (typeof read !== 'object' || read === null || Array.isArray(read)) {
            return { document, key: kept };
        }
        const entries = Object.entries(read).map(([name, value]: [string, unknown]) => [
            name,
            fields[name] ?? value,
        ]);
        return { document: JSON.stringify(Object.fromEntries(entries)), key: kept };
    } catch {
        return { document, key: kept };
    }
}

function unclockedDumped(row: unknown): unknown {
    if (
        typeof row !== 'object' ||
        row === null ||
        !('store' in row) ||
        !('key' in row) ||
        !('document' in row) ||
        typeof row.key !== 'string' ||
        typeof row.document !== 'string'
    ) {
        return row;
    }
    return { ...row, ...unclockedRow(String(row.store), row.key, row.document) };
}

function placeOf(row: unknown): string {
    return typeof row === 'object' && row !== null
        ? [
              storeOf(row),
              'key' in row ? String(row.key) : '',
              'document' in row ? String(row.document) : '',
          ].join('\n')
        : '';
}

// invariant: the answer of a dump of the memory is read with the time and the random id of each row written as
// `drawn` says, whichever engine told it, its rows then in the order of their store, key and document, since the
// memory orders operations by an id no two runs share; an answer that holds no such row, and any other answer, is as
// told.
export function unclocked(line: string, told: string): string {
    const answer = callOf(line) === 'memory.dump' ? answerOf(told) : undefined;
    if (answer === undefined || !Array.isArray(answer.rows)) {
        return told;
    }
    const rows = answer.rows
        .map(unclockedDumped)
        .toSorted((left, right) => (placeOf(left) < placeOf(right) ? -1 : 1));
    return JSON.stringify(rows) === JSON.stringify(answer.rows)
        ? told
        : `${marshal({ answer: { ...answer, rows } })}\n`;
}
