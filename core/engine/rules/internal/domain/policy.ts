import type { Id, Last } from '../../contract/rules.ts';

export type Candidate = { readonly name: string; readonly guest: string };
export type Bench = {
    readonly guest?: string;
    readonly manual?: boolean;
    // value: one left whose guest is known to be another, not only one nothing can tell.
    readonly other?: boolean;
    // value: a throwaway whose guest is known to be gone, so only what Spwn kept of it is left to forget.
    readonly gone?: boolean;
    readonly id: string;
    // value: the name a person knows it by, its id when none is said.
    readonly name?: string;
    readonly image: string;
    readonly made: string;
    readonly completed: string;
    readonly eligible: boolean;
    readonly stopped: boolean;
    readonly ephemeral: boolean;
};

export function expired(one: Bench): boolean {
    return one.gone === true || (one.ephemeral && one.stopped && one.eligible);
}

export function pressure(free: number, total: number, wanted: number): string {
    if (!(total > 0 && free >= 0 && free <= total && wanted > 0)) {
        return 'the host disk size or free space is unknown';
    }
    const left = free - wanted;
    return left * 100 >= 15 * total
        ? ''
        : `${String(free)} GiB free of ${String(total)}, ${String(wanted)} GiB requested, ${String(left)} GiB would remain, below 15%`;
}

export type Run = { readonly at: string; readonly rule?: string; readonly outcome: string };

export function latest(id: Id, lines: readonly Run[]): { readonly last?: Last } {
    const runs = lines.filter((one) => one.rule === id);
    const at = runs.at(-1)?.at;
    if (at === undefined) {
        return {};
    }
    const group = runs.filter((one) => one.at.slice(0, 10) === at.slice(0, 10));
    const failed = group.filter((one) => one.outcome !== 'done').length;
    return { last: { at, machines: group.length, failed, retried: 0 } };
}
