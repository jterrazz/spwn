import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Guest } from '../../../../hypervisor/contract/hypervisor.ts';
import { folded } from '../../domain/name.ts';
import { forgetOf } from './forget.ts';
import type { Host } from './host.ts';
import { inventory } from './record.ts';
import type { Record } from './record.ts';

type Identity = Pick<Record, 'completed' | 'id' | 'made'>;
type Observation = Identity & { readonly start: number };
type Entry = Awaited<ReturnType<typeof inventory>>[number];

function same(left: Identity, right: Identity): boolean {
    return left.id === right.id && left.made === right.made && left.completed === right.completed;
}

function instant(value: string, claim: boolean): number {
    const time = Date.parse(value);
    if (!Number.isFinite(time) || value.length !== (claim ? 20 : 24)) {
        return Number.NaN;
    }
    const iso = new Date(time).toISOString();
    return value === (claim ? iso.replace('.000Z', 'Z') : iso) ? time : Number.NaN;
}

function byId(guests: readonly Guest[]): ReadonlyMap<string, Guest> {
    const unique = new Map<string, Guest>();
    for (const guest of guests) {
        const name = folded(guest.name);
        if (!name || unique.has(name) || typeof guest.running !== 'boolean') {
            throw new Error('The local guest inventory is ambiguous.');
        }
        unique.set(name, guest);
    }
    return unique;
}

// invariant: the claim identifies the creation forever. Only an observed completed creation starts a
// monotonic lower bound. After a restart a fresh observation starts at zero.
export class Benches {
    readonly #host: Host;
    readonly #elapsed: () => number;
    readonly #seen = new Map<string, Observation>();

    constructor(host: Host, elapsed?: () => number) {
        this.#host = host;
        this.#elapsed = () => {
            try {
                const tick = elapsed?.();
                return tick !== undefined && tick >= 0 && Number.isFinite(tick) ? tick : Number.NaN;
            } catch {
                return Number.NaN;
            }
        };
    }

    started(one: Record): void {
        this.#seen.delete(one.id);
        const tick = this.#elapsed();
        if (one.completed !== undefined && Number.isFinite(tick)) {
            this.#seen.set(one.id, {
                id: one.id,
                made: one.made,
                completed: one.completed,
                start: Math.ceil(tick),
            });
        }
    }

    #old(one: Entry): boolean {
        const claim = instant(one.made, true);
        const end = instant(one.completed, false);
        const now = this.#host.clock().getTime();
        const tick = this.#elapsed();
        if (!one.ephemeral || !(claim <= end && end <= now) || !Number.isFinite(tick)) {
            this.#seen.delete(one.id);
            return false;
        }
        const held = this.#seen.get(one.id);
        if (!held || !same(held, one) || tick < held.start) {
            this.#seen.set(one.id, {
                id: one.id,
                made: one.made,
                completed: one.completed,
                start: Math.ceil(tick),
            });
            return false;
        }
        return Math.min(now - end, Math.floor(tick) - held.start) > 86_400_000;
    }

    async inspect(context: Context) {
        const host = this.#host;
        const opened = await host.open(context);
        const guests = byId(await opened.guests(context));
        const rows = await inventory(host.shelf, context);
        for (const id of this.#seen.keys()) {
            if (!rows.some((row) => row.id === id)) {
                this.#seen.delete(id);
            }
        }
        return rows.map((row) => {
            const guest = guests.get(row.id);
            const stopped = guest?.name === row.id && !guest.running;
            return { ...row, stopped, eligible: this.#old(row) && stopped };
        });
    }

    // invariant: the caller holds the turn and images exclusively. No name lookup may redirect a deletion.
    async remove(context: Context, expected: Identity): Promise<void> {
        const host = this.#host;
        const opened = await host.open(context);
        const guests = byId(await opened.guests(context));
        const rows = await inventory(host.shelf, context);
        const one = rows.find((row) => row.id === expected.id);
        const guest = guests.get(expected.id);
        if (
            !one ||
            !same(one, expected) ||
            !this.#old(one) ||
            guest?.name !== one.id ||
            guest.running ||
            context.signal.aborted
        ) {
            throw new Error('The bench is no longer safe to delete.');
        }
        await opened.delete(context, one.id);
        const [kept] = await host.book.get(context, one.id);
        if (!kept || !same(kept, one) || kept.ephemeral !== true) {
            throw new Error('The bench record changed during deletion.');
        }
        await host.book.delete(context, one.id);
        this.#seen.delete(one.id);
        await forgetOf(context, kept, host.forget);
    }
}
