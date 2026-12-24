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

// invariant: optional journal, package, image and machine fields, and the copies a move left, need no row rewrite.
export const releases: readonly Release[] = [
    { release: '0.1', stamp: 458_718_312 },
    { release: '0.2', stamp: 200_704_365, step: () => undefined },
    { release: '0.3', stamp: 484_085_861, step: () => undefined },
    { release: '0.4', stamp: 157_050_867, step: () => undefined },
    { release: '0.5', stamp: 1_405_154_838, step: () => undefined },
    { release: '0.6', stamp: 220_679_002, step: () => undefined },
    { release: '0.7', stamp: 303_869_782, step: () => undefined },
    { release: '0.8', stamp: 108_223_761, step: () => undefined },
    { release: '0.9', stamp: 74_867_634, step: () => undefined },
    { release: '0.10', stamp: 1_154_421_698, step: () => undefined },
    { release: '0.11', stamp: 1_490_653_364, step: () => undefined },
    { release: '0.12', stamp: 1_187_370_051, step: () => undefined },
    { release: '0.13', stamp: 86_499_533, step: () => undefined },
    { release: '0.14', stamp: 1_642_673_982, step: () => undefined },
    { release: '0.15', stamp: 1_051_441_738, step: () => undefined },
    { release: '0.16', stamp: 1_134_116_455, step: () => undefined },
    { release: '0.17', stamp: 1_150_430_136, step: () => undefined },
    { release: '0.18', stamp: 331_280_282, step: () => undefined },
    { release: '0.19', stamp: 687_669_638, step: () => undefined },
    { release: '0.20', stamp: 328_313_342, step: () => undefined },
    { release: '0.21', stamp: 1_101_045_583, step: () => undefined },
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
    return `the memory of this build is stamped ${String(build)}, and the last release, ${head?.release ?? 'none'}, is stamped ${String(head?.stamp ?? 0)}: append a release to core/engine/memory/internal/domain/releases.ts with this stamp and the step that brings the rows of ${head?.release ?? 'none'} to it`;
}
