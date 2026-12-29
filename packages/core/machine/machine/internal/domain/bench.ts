import type { Guest, Proof } from '../../../hypervisor/contract/hypervisor.ts';
import type { Creation, InventoryEntry } from './inventory.ts';

// value: one full day in milliseconds. Both clocks must have passed it.
const day = 86_400_000;

type Observation = Creation & { readonly start: number };

export function sameCreation(left: Creation, right: Creation): boolean {
    return (
        (left.guest ?? '') === (right.guest ?? '') &&
        left.id === right.id &&
        left.made === right.made &&
        (left.completed ?? '') === (right.completed ?? '')
    );
}

function instant(value: string, claim: boolean): number {
    const time = Date.parse(value);
    if (!Number.isFinite(time) || value.length !== (claim ? 20 : 24)) {
        return Number.NaN;
    }
    const iso = new Date(time).toISOString();
    return value === (claim ? iso.replace('.000Z', 'Z') : iso) ? time : Number.NaN;
}

// value: an observation belongs to one creation. A restart, a missing clock or a backwards tick loses its age.
export class BenchAges {
    readonly #seen = new Map<string, Observation>();

    discard(id: string): void {
        this.#seen.delete(id);
    }

    retain(rows: readonly InventoryEntry[]): void {
        const present = new Set(rows.map((row) => row.id));
        for (const id of this.#seen.keys()) {
            if (!present.has(id)) {
                this.discard(id);
            }
        }
    }

    started(one: Creation, tick: number): void {
        this.discard(one.id);
        if (
            (one.guest ?? '') !== '' &&
            (one.completed ?? '') !== '' &&
            Number.isFinite(tick) &&
            tick >= 0
        ) {
            this.#seen.set(one.id, {
                id: one.id,
                made: one.made,
                guest: one.guest ?? '',
                completed: one.completed ?? '',
                start: Math.ceil(tick),
            });
        }
    }

    old(one: InventoryEntry, now: number, tick: number): boolean {
        const claim = instant(one.made, true);
        const end = instant(one.completed, false);
        if (!one.ephemeral || !(claim <= end && end <= now) || !Number.isFinite(tick) || tick < 0) {
            this.discard(one.id);
            return false;
        }
        const held = this.#seen.get(one.id);
        if (!held || !sameCreation(held, one) || tick < held.start) {
            this.started(one, tick);
            return false;
        }
        return Math.min(now - end, Math.floor(tick) - held.start) > day;
    }
}

// value: which creation the night may remove, and why the others stay.
export function judgedBench(
    row: InventoryEntry,
    guest: Guest | undefined,
    evidence: { readonly gone: boolean; readonly proof: Proof; readonly old: boolean },
) {
    const exact = evidence.proof === 'same';
    const stopped = exact && guest?.running === false;
    return {
        ...row,
        gone: evidence.gone,
        manual: row.ephemeral && !exact && !evidence.gone,
        other: row.ephemeral && evidence.proof === 'other',
        stopped,
        eligible: row.ephemeral && exact && evidence.old && stopped,
    };
}
