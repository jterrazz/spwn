import type { Row } from '../../../../kernel/record/record.ts';

// value: the rows of the memory as a step of a release rewrites them, on the one connection, inside the one step that
// brings the memory forward.
export type Rows = {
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

// value: every release of the program, in the order they were given, each named once and stamped once. The first is
// the switch's, which brings nothing forward, since nothing of the old program is read or kept (decision 029). Until
// the switch ships, its stamp follows the shape of the memory; once it has shipped, a moved shape is a release appended
// with its step, never a stamp rewritten (`make memory-released`).
export const releases: readonly Release[] = [
    { release: 'switch', stamp: 379_964_600 },
    { release: 'fleet-source', stamp: 731_968_855, step: asTheyAre },
    { release: 'formula', stamp: 1_238_457_447, step: widened },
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
