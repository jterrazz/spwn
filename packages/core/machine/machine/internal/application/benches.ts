import type { Context } from '../../../../kernel/confirmation/context.ts';
import { identityOf, provedBy } from '../../../hypervisor/contract/hypervisor.ts';
import type { Guest, Proof } from '../../../hypervisor/contract/hypervisor.ts';
import { BenchAges, judgedBench, sameCreation } from '../domain/bench.ts';
import { guestsById } from '../domain/inventory.ts';
import type { Creation, InventoryEntry } from '../domain/inventory.ts';
import type { BenchGuests, BenchHost } from './gateway/benches.ts';

type Claims = (context: Context) => Promise<ReadonlySet<string>>;

function instant(value: string, claim: boolean): number {
    const time = Date.parse(value);
    if (!Number.isFinite(time) || value.length !== (claim ? 20 : 24)) {
        return Number.NaN;
    }
    const iso = new Date(time).toISOString();
    return value === (claim ? iso.replace('.000Z', 'Z') : iso) ? time : Number.NaN;
}

// invariant: a guest is gone only when its identity was kept and no folder holds that mark.
async function goneFrom(
    opened: BenchGuests,
    context: Context,
    row: InventoryEntry,
): Promise<boolean> {
    if (!row.ephemeral || row.guest === '' || opened.bearer === undefined) {
        return false;
    }
    try {
        return (await opened.bearer(context, row.id, row.guest)) === '';
    } catch {
        return false;
    }
}

async function proofOf(opened: BenchGuests, context: Context, row: InventoryEntry): Promise<Proof> {
    return row.ephemeral ? provedBy(row.guest, await identityOf(opened, context, row.id)) : 'same';
}

// invariant: losing completion can only revoke deletion. Forgetting a missing guest still requires its original mark and claim.
function unchanged(rows: readonly InventoryEntry[], expected: Creation): void {
    const current = rows.find((row) => row.id === expected.id);
    const kept = current?.completed === '' ? { ...expected, completed: '' } : expected;
    if (current?.ephemeral !== true || !sameCreation(current, kept)) {
        throw new Error('The bench is no longer safe to delete.');
    }
}

export class Benches {
    readonly #host: BenchHost;
    readonly #ages = new BenchAges();

    constructor(host: BenchHost) {
        this.#host = host;
    }

    started(one: Creation): void {
        this.#ages.started(one, this.#host.elapsed());
    }

    async #withdraw(context: Context, one: Creation, removing: boolean): Promise<void> {
        this.#ages.discard(one.id);
        if ((one.completed ?? '') !== '') {
            await this.#host.records.withdraw(context, one, removing);
        }
    }

    async beforeDelete(context: Context, id: string): Promise<void> {
        const one = await this.#host.records.current(context, id);
        if (one !== undefined) {
            await this.#withdraw(context, one, true);
        }
    }

    async #judge(
        context: Context,
        opened: BenchGuests,
        row: InventoryEntry,
        source: { readonly guest: Guest | undefined; readonly image: boolean },
    ) {
        const { guest, image } = source;
        const sure = guest?.name === row.id && !image;
        const proof = sure ? await proofOf(opened, context, row) : 'unproved';
        const gone = guest === undefined && (await goneFrom(opened, context, row));
        if (proof !== 'same' && row.ephemeral) {
            await this.#withdraw(context, row, false);
            return judgedBench({ ...row, completed: '' }, guest, { gone, proof, old: false });
        }
        const old =
            proof === 'same' &&
            this.#ages.old(row, {
                claim: instant(row.made, true),
                end: instant(row.completed, false),
                now: this.#host.now(),
                tick: this.#host.elapsed(),
            });
        return judgedBench(row, guest, { gone, proof, old });
    }

    async #observed(context: Context, claims: Claims, expected?: Creation) {
        const opened = await this.#host.open(context);
        const rows = await this.#host.records.inventory(context);
        if (expected !== undefined) {
            unchanged(rows, expected);
        }
        const images = await claims(context);
        const guests = guestsById(await opened.guests(context));
        this.#ages.retain(rows);
        const checked = [];
        for (const row of rows) {
            checked.push(
                await this.#judge(context, opened, row, {
                    guest: guests.get(row.id),
                    image: images.has(row.id),
                }),
            );
        }
        return { opened, checked };
    }

    async inspect(context: Context, claims: Claims) {
        const { checked } = await this.#observed(context, claims);
        return checked;
    }

    // invariant: the caller holds the turn and this machine. A name lookup cannot redirect a removal.
    async remove(context: Context, expected: Creation, claims: Claims): Promise<void> {
        const { opened, checked } = await this.#observed(context, claims, expected);
        const one = checked.find((row) => row.id === expected.id);
        context.signal.throwIfAborted();
        if (one?.gone === true) {
            await this.#host.records.forget(context, one);
            return;
        }
        if (one?.eligible !== true || !sameCreation(one, expected)) {
            throw new Error('The bench is no longer safe to delete.');
        }
        await this.#withdraw(context, one, true);
        await opened.delete(context, one.id, one.guest);
        await this.#host.records.forget(context, { id: one.id, made: one.made });
    }
}
