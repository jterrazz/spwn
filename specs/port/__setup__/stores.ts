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
