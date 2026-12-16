import type { Id, Last } from '../../contract/rules.ts';

export type Bench = {
    readonly id: string;
    readonly image: string;
    readonly made: string;
    readonly stopped: boolean;
    readonly ephemeral: boolean;
};

export function expired(one: Bench, age: number): boolean {
    return one.ephemeral && one.stopped && age > 86_400_000;
}

export function windowOf(at: Date, hour: string): string {
    const [h, m] = hour.split(':').map(Number);
    const minutes = (at.getHours() - Number(h)) * 60 + at.getMinutes() - Number(m);
    return minutes >= 0 && minutes < 5
        ? [at.getFullYear(), at.getMonth() + 1, at.getDate()].join('-')
        : '';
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
