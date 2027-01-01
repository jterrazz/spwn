import { askedElsewhere } from '../../../../engine/device/contract/presented.ts';
import { planOf } from '../../../../extension/filed.ts';
import { isGiven, isWithheld } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Granted } from '../../contract/scope.ts';
import { keptFor, levelOf, looks } from '../domain/level.ts';
import type { Level } from '../domain/level.ts';
import type { Fleet, Made, Rows } from './gateway.ts';

// value: what stands for a machine now. `disk` is the identity of its disk when it is the very one Spwn made, empty
// when that cannot be told; `kept` is the level its row says, and `level` the one it has: none over another disk.
export type Now = {
    readonly damaged: boolean;
    readonly disk: string;
    readonly guarded: boolean;
    readonly kept: Level;
    readonly level: Level;
    readonly made: Made | undefined;
    readonly row: Granted | undefined;
};

// value: what a row says once a step ran, and the file that says it, none when none does.
export type Next = {
    readonly file: string | undefined;
    readonly guarded: boolean;
    readonly level: Level;
};

const unmade: Now = {
    damaged: false,
    disk: '',
    guarded: false,
    kept: looks,
    level: looks,
    made: undefined,
    row: undefined,
};

// invariant: the owner is whoever speaks on this computer: never a paired device nor a machine, never a run nobody watches.
export function owns(context: Context): boolean {
    return !askedElsewhere(context) && !isWithheld(context);
}

// invariant: a row holds a scope only with the disk it was given to, and keeps the last file that said it.
function rowOf({ disk, row }: Now, next: Next, plan: string): Omit<Granted, 'at' | 'creation'> {
    const file = next.file ?? row?.file;
    return {
        ...(next.level === looks ? {} : { disk, scopes: keptFor(next.level) }),
        ...(next.guarded ? { protected: true } : {}),
        ...(file === undefined ? {} : { file }),
        ...(plan === '' ? {} : { plan }),
    };
}

// value: what each machine was given, read beside the disk that stands now.
export class Standing {
    readonly #fleet: Fleet;
    readonly #rows: Rows;
    readonly #told = new Set<() => void>();

    constructor(rows: Rows, fleet: Fleet) {
        this.#rows = rows;
        this.#fleet = fleet;
    }

    // value: says when a row was written or dropped, or a machine is gone, until what it answers is called.
    changed(told: () => void): () => void {
        this.#told.add(told);
        return () => {
            this.#told.delete(told);
        };
    }

    // invariant: a doubt gives nothing and still protects: a row that cannot be read has no scope and counts as
    // protected, and a scope kept for another disk, or beside a disk that cannot be told, is none. The disk is read
    // only for a scope.
    async now(context: Context, name: string, asks: boolean): Promise<Now> {
        const { find } = this.#fleet;
        const made = await find(context, name);
        if (made === undefined) {
            return unmade;
        }
        const { damaged, granted: row } = await this.#rows.read(context, made.creation);
        const kept = levelOf(row?.scopes);
        const live = asks || kept !== looks ? await this.#fleet.disk(context, made.id) : '';
        const disk = this.#fleet.same(made.disk, live) ? live : '';
        const proven = disk !== '' && this.#fleet.same(row?.disk ?? '', disk);
        const guarded = damaged || row?.protected === true;
        return { damaged, disk, guarded, kept, level: proven ? kept : looks, made, row };
    }

    // invariant: only the owner's own word writes a row, and one that says nothing is no row.
    async write(context: Context, now: Now, next: Next): Promise<boolean> {
        const { made } = now;
        if (made === undefined || !owns(context) || !isGiven(context)) {
            return false;
        }
        if (next.level === looks && !next.guarded) {
            await this.#rows.drop(context, made.creation);
        } else {
            const said = rowOf(now, next, planOf(context));
            const at = this.#fleet.now().toISOString();
            await this.#rows.write(context, { ...said, at, creation: made.creation });
        }
        this.tell();
        return true;
    }

    tell(): void {
        for (const told of this.#told) {
            told();
        }
    }
}
