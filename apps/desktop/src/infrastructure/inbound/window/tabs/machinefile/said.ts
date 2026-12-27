import type { Check } from '../../../../../application/fleet/model.ts';
import { stamp } from '../../../../../application/fleet/said.ts';

const lastChecked = (at: number, now: number): string | undefined =>
    at === 0 ? undefined : `last checked ${stamp(at, now)}`;

// invariant: what could not be checked says why, once; only with no reason does it say when it was last checked.
export function uncheckedOf(at: number, now: number, why?: string): string {
    const said = why ?? lastChecked(at, now);
    return said === undefined ? "Can't check" : `Can't check · ${said}`;
}

// value: what the line above every row says when none could be checked: the reason they share, and one date.
export function noneChecked(
    whys: readonly (string | undefined)[],
    at: number,
    now: number,
): string {
    const [why, ...others] = new Set(whys);
    const shared = others.length === 0 ? why : undefined;
    return ["Can't check", shared, lastChecked(at, now)]
        .filter((one) => one !== undefined)
        .join(' · ');
}

// value: how many checks and how many programs are in order. The ring adds both, and the machine's page counts only the
// value: checks, so its tooltip tells them apart.
export function countedOf(checks: readonly Check[]): string {
    const programs = checks.filter((one) => one.area === 'Programs');
    const others = checks.filter((one) => one.area !== 'Programs');
    return [[others, 'checks'] as const, [programs, 'programs'] as const]
        .filter(([all]) => all.length > 0)
        .map(([all, what]) => {
            const pass = all.filter((one) => one.state === 'pass').length;
            return `${String(pass)} of ${String(all.length)} ${what}`;
        })
        .join(', ');
}
