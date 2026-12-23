import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { identityOf, provedBy } from '../../../../hypervisor/contract/hypervisor.ts';
import type { Guest, Hypervisor, Proof } from '../../../../hypervisor/contract/hypervisor.ts';
import { folded } from '../../domain/name.ts';
import { forgetOf } from './forget.ts';
import type { Host } from './host.ts';
import { building, inventory, unread, written } from './record.ts';
import type { Record } from './record.ts';

type Claims = (context: Context) => Promise<ReadonlySet<string>>;
type Identity = Pick<Record, 'completed' | 'guest' | 'id' | 'made'>;
type Observation = Identity & { readonly start: number };
type Entry = Awaited<ReturnType<typeof inventory>>[number];

function same(left: Identity, right: Identity): boolean {
    return (
        (left.guest ?? '') === (right.guest ?? '') &&
        left.id === right.id &&
        left.made === right.made &&
        left.completed === right.completed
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

async function proofOf(opened: Hypervisor, context: Context, row: Entry): Promise<Proof> {
    return row.ephemeral
        ? provedBy(row.guest ?? '', await identityOf(opened, context, row.id))
        : 'same';
}

// value: what stands under the id of a row now, and whether its guest is gone for good.
type Found = {
    readonly gone: boolean;
    readonly guest: Guest | undefined;
    readonly proof: Proof;
};

// invariant: with nobody to ask, a guest is gone only when its identity was kept and no folder holds its mark; what
// cannot be read is not gone.
async function goneFrom(opened: Hypervisor, context: Context, row: Entry): Promise<boolean> {
    if (!row.ephemeral || row.guest === '' || opened.bearer === undefined) {
        return false;
    }
    const now = await opened.bearer(context, row.id, row.guest).catch(() => undefined);
    return now === '';
}

// value: whether a record is still the one of that creation, its permission to delete withdrawn.
function retired(kept: Record, one: Identity): boolean {
    return (
        kept.id === one.id &&
        kept.made === one.made &&
        kept.completed === undefined &&
        kept.guest === undefined &&
        kept.ephemeral === true
    );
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
        if (one.guest !== undefined && one.completed !== undefined && Number.isFinite(tick)) {
            this.#seen.set(one.id, {
                guest: one.guest,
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
                guest: one.guest,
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
    // Withdraw only this creation's completion evidence. Keep its record and creation id across restarts, and the identity
    // of its guest until a removal begins, so a delete still knows another guest from one nothing can tell.
    async #retire(context: Context, one: Identity, removing = true): Promise<void> {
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
            return written({ ...kept, completed: '', ...(removing ? { guest: '' } : {}) });
        });
    }

    async beforeDelete(context: Context, id: string): Promise<void> {
        const [one] = await this.#host.book.get(context, id);
        if (one?.ephemeral === true && one.id === id) {
            await this.#retire(context, one);
        }
    }

    #discardMissing(rows: readonly Entry[]) {
        const present = new Set(rows.map((row) => row.id));
        for (const id of this.#seen.keys()) {
            if (!present.has(id)) {
                this.#seen.delete(id);
            }
        }
    }

    // value: a row as the night judges it, beside the guest its id has now: whether it may go, and why it stays.
    #judged(row: Entry, { gone, guest, proof }: Found) {
        const exact = proof === 'same';
        const stopped = exact && guest?.running === false;
        return {
            ...row,
            gone,
            manual: row.ephemeral && !exact && !gone,
            other: row.ephemeral && proof === 'other',
            stopped,
            eligible: exact && this.#old(row) && stopped,
        };
    }

    async #observed(context: Context, claims: Claims) {
        const host = this.#host;
        const opened = await host.open(context);
        const rows = await inventory(host.shelf, context);
        const images = await claims(context);
        const { ambiguous, unique } = byId(await opened.guests(context));
        this.#discardMissing(rows);
        const checked = [];
        for (const row of rows) {
            const guest = unique.get(row.id);
            const sure = guest?.name === row.id && !images.has(row.id);
            const proof = sure ? await proofOf(opened, context, row) : 'unproved';
            if (proof !== 'same' && row.ephemeral) {
                await this.#retire(context, row, false);
            }
            const gone =
                guest === undefined && !ambiguous && (await goneFrom(opened, context, row));
            checked.push(this.#judged(row, { gone, guest, proof }));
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

    // invariant: a record another make wrote since is left whole.
    async #forgotten(context: Context, one: Identity, expected: Identity): Promise<void> {
        context.signal.throwIfAborted();
        const { book, forget } = this.#host;
        const [kept] = await book.get(context, one.id);
        if (kept?.made !== expected.made || kept.guest !== one.guest) {
            throw new Error('The bench changed before it was forgotten.');
        }
        await book.delete(context, one.id);
        await forgetOf(context, kept, forget);
    }

    // invariant: the caller holds the turn and images exclusively. No name lookup may redirect a deletion.
    async remove(context: Context, expected: Identity, claims: Claims): Promise<void> {
        const host = this.#host;
        const { opened, checked } = await this.#observed(context, claims);
        const one = checked.find((row) => row.id === expected.id);
        if (one?.gone === true) {
            await this.#forgotten(context, one, expected);
            return;
        }
        if (one?.eligible !== true || !same(one, expected) || context.signal.aborted) {
            throw new Error('The bench is no longer safe to delete.');
        }
        await this.#retire(context, one);
        await opened.delete(context, one.id, one.guest);
        const [kept] = await host.book.get(context, one.id);
        if (!kept || !retired(kept, one)) {
            throw new Error('The bench record changed during deletion.');
        }
        await host.book.delete(context, one.id);
        await forgetOf(context, kept, host.forget);
    }
}
