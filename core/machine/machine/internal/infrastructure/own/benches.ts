import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Guest } from '../../../../hypervisor/contract/hypervisor.ts';
import { folded } from '../../domain/name.ts';
import { forgetOf } from './forget.ts';
import type { Host } from './host.ts';
import { building, inventory, unread, written } from './record.ts';
import type { Record } from './record.ts';

type Claims = (context: Context) => Promise<ReadonlySet<string>>;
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

function byId(guests: readonly Guest[]) {
    const unique = new Map<string, Guest | undefined>();
    let ambiguous = false;
    for (const guest of guests) {
        const name = folded(guest.name);
        if (!name || unique.has(name) || typeof guest.running !== 'boolean') {
            ambiguous = true;
            unique.set(name, undefined);
            continue;
        }
        unique.set(name, guest);
    }
    return { ambiguous, unique };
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

    // invariant: once the original guest is lost, its name cannot prove the identity of a replacement.
    // Withdraw only this creation's completion evidence. Keep its record and creation id across restarts.
    async #retire(context: Context, one: Identity): Promise<void> {
        this.#seen.delete(one.id);
        if ((one.completed ?? '') === '') {
            return;
        }
        await this.#host.book.amend(context, one.id, (kept) => {
            if (
                !kept ||
                !same(kept, one) ||
                kept.ephemeral !== true ||
                building(kept) ||
                kept.system === unread ||
                (kept.operation ?? '') !== ''
            ) {
                throw new Error('The bench changed before deletion.');
            }
            return written({ ...kept, completed: '' });
        });
    }

    async beforeDelete(context: Context, id: string): Promise<void> {
        const [one] = await this.#host.book.get(context, id);
        if (one?.ephemeral === true && one.id === id) {
            await this.#retire(context, one);
        }
    }

    async #observed(context: Context, claims: Claims) {
        const host = this.#host;
        const opened = await host.open(context);
        const rows = await inventory(host.shelf, context);
        const images = await claims(context);
        const { ambiguous, unique } = byId(await opened.guests(context));
        for (const id of this.#seen.keys()) {
            if (!rows.some((row) => row.id === id)) {
                this.#seen.delete(id);
            }
        }
        const checked = [];
        for (const row of rows) {
            const guest = unique.get(row.id);
            const exact = guest?.name === row.id && !images.has(row.id);
            if (!exact && row.ephemeral) {
                await this.#retire(context, row);
            }
            const stopped = exact && !guest.running;
            checked.push({ ...row, stopped, eligible: exact && this.#old(row) && stopped });
        }
        if (ambiguous) {
            throw new Error('The local guest inventory is ambiguous.');
        }
        return { opened, checked };
    }

    async inspect(context: Context, claims: Claims) {
        const { checked } = await this.#observed(context, claims);
        return checked;
    }

    // invariant: the caller holds the turn and images exclusively. No name lookup may redirect a deletion.
    async remove(context: Context, expected: Identity, claims: Claims): Promise<void> {
        const host = this.#host;
        const { opened, checked } = await this.#observed(context, claims);
        const one = checked.find((row) => row.id === expected.id);
        if (one?.eligible !== true || !same(one, expected) || context.signal.aborted) {
            throw new Error('The bench is no longer safe to delete.');
        }
        await this.#retire(context, one);
        await opened.delete(context, one.id);
        const [kept] = await host.book.get(context, one.id);
        if (
            !kept ||
            kept.id !== one.id ||
            kept.made !== one.made ||
            kept.completed !== undefined ||
            kept.ephemeral !== true
        ) {
            throw new Error('The bench record changed during deletion.');
        }
        await host.book.delete(context, one.id);
        await forgetOf(context, kept, host.forget);
    }
}
