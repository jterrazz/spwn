import { wire } from '../../../kernel/schema/schema.ts';

// value: the six states of an item a Machinefile names, an app a plugin installs: `present`, held as the file asks;
// `absent`, named and not on the machine; `outdated`, held at a version its manager no longer names as its newest;
// `changed`, held otherwise than the file now asks, by another manager or from a plugin whose file changed since;
// `extra`, installed by Spwn and named by the file no longer; `unknown`, not read.
export const present = 'present';
export const absent = 'absent';
export const outdated = 'outdated';
export const changed = 'changed';
export const extra = 'extra';
export const unknown = 'unknown';

// value: the two states of a check that was read: the value the file expects, or another.
export const asExpected = 'as expected';
export const needsALook = 'needs a look';

// value: what a row is of: an item a plugin installs, or a check a plugin reads.
export const item = 'item';
export const check = 'check';

// value: one line of what a machine is beside what its file asks, the same to the window and to `--json`: the item or
// the check by its name, its state, and what is known of it: the manager that holds it and the name it holds it by,
// the version or the value read (`have`), the value the file expects (`want`), the newest version its manager names
// (`latest`), why it is in that state, what brings it back, and, for a check that reads signed out, the key of the
// service to sign in to (`signin`), never a command. An item says besides what a person did by hand to what its plugin
// placed (`handmade`): `gone` or `changed`, why, and what brings the plugin's own back. It is theirs, so it never differs.
export type Row = {
    readonly kind: string;
    readonly item: string;
    readonly state: string;
    readonly manager?: string;
    readonly package?: string;
    readonly have?: string;
    readonly want?: string;
    readonly latest?: string;
    readonly why?: string;
    readonly fix?: string;
    readonly signin?: string;
    readonly handmade?: { readonly state: string; readonly why: string; readonly fix: string };
};

const handmade = wire.document('OverviewHandmade', {
    state: wire.text(),
    why: wire.text(),
    fix: wire.text(),
});

export const row = wire.document('OverviewRow', {
    kind: wire.text(),
    item: wire.text(),
    state: wire.text(),
    manager: wire.sometimes(wire.text()),
    package: wire.sometimes(wire.text()),
    have: wire.sometimes(wire.text()),
    want: wire.sometimes(wire.text()),
    latest: wire.sometimes(wire.text()),
    why: wire.sometimes(wire.text()),
    fix: wire.sometimes(wire.text()),
    signin: wire.sometimes(wire.text()),
    handmade: wire.sometimes(handmade),
});

// value: the verdict of a machine, a count: how many rows differ from what the file asks, how many could not be
// read, and the words that say it: `In order` only with positive evidence.
export type Verdict = {
    readonly says: string;
    readonly differ: number;
    readonly unread: number;
};

export const verdict = wire.document('Verdict', {
    says: wire.text(),
    differ: wire.integer(),
    unread: wire.integer(),
});

// value: what one read of a machine answers: its rows, the items first, then the checks, and their verdict.
export type Judged = {
    readonly rows: readonly Row[];
    readonly verdict: Verdict;
};

// value: whether a row is as its file asks: an item held as asked, a check that reads the value expected.
function inOrder(one: Row): boolean {
    return one.state === present || one.state === asExpected;
}

// invariant: the verdict is a count and nothing else, the same for this brick and for any brick that keeps rows and
// replaces one: it is computed here alone. A row that could not be read is never counted as one that
// differs, and never lets the machine be said in order: what nobody read is said not read.
export function verdictOf(rows: readonly Row[]): Verdict {
    if (rows.length === 0) {
        return { differ: 0, says: 'No observations', unread: 0 };
    }
    const unread = rows.filter((one) => one.state === unknown).length;
    const differ = rows.filter((one) => !inOrder(one) && one.state !== unknown).length;
    if (differ > 0) {
        return { differ, says: `${differ} differ`, unread };
    }
    return { differ, says: unread > 0 ? `${unread} not read` : 'In order', unread };
}

export function passing(result: undefined | Verdict): boolean {
    return result?.says === 'In order' && result.differ === 0 && result.unread === 0;
}
