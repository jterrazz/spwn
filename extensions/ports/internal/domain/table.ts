import { same } from './ports.ts';
import type { Declared, Entry, Share } from './ports.ts';

// value: one entry a Mac serves for a guest, and that guest's name.
export type Carried = { readonly entry: Entry; readonly guest: string };

type Fields = {
    readonly carried?: readonly Carried[];
    readonly declared?: readonly Declared[];
    readonly owed?: readonly Entry[];
    readonly plain?: boolean;
    readonly shares?: readonly Share[];
};

function written(entry: Entry): unknown {
    return {
        port: entry.port,
        served: entry.served,
        funnel: entry.funnel,
        ...(entry.plain === true ? { plain: true } : {}),
        target: entry.target,
    };
}

// value: what Spwn keeps of the ports of one machine, as one document: whether its private shares are served over
// plain http, the shares, the ports declared public from outside, and the entries of the private network it stopped
// sharing that the network did not take back yet; on a Mac, the entries it serves for its guests, each with the guest
// it proxies to, so its own beat takes back one whose guest is gone or moved.
export class Table {
    readonly plain: boolean;
    readonly shares: readonly Share[];
    readonly declared: readonly Declared[];
    readonly owed: readonly Entry[];
    readonly carried: readonly Carried[];

    constructor(given: Fields = {}) {
        this.plain = given.plain ?? false;
        this.shares = given.shares ?? [];
        this.declared = given.declared ?? [];
        this.owed = given.owed ?? [];
        this.carried = given.carried ?? [];
    }

    // value: the table carrying one entry for a guest, or no longer, any row of the same guest and entry replaced.
    carrying(row: Carried, kept: boolean): Table {
        const others = this.carried.filter(
            (one) => one.guest !== row.guest || !same(one.entry, row.entry),
        );
        return this.#changed({ carried: kept ? [...others, row] : others });
    }

    // value: the table carrying those rows alone.
    keeping(carried: readonly Carried[]): Table {
        return this.#changed({ carried });
    }

    // value: the share of that port, and none when none is kept.
    share(of: number): Share | undefined {
        return this.shares.find((one) => one.port === of);
    }

    // value: the private shares served by the other scheme than the one asked, which a switch to it moves.
    moving(plain: boolean): readonly (Share & { readonly entry: Entry })[] {
        return this.shares.filter(
            (one): one is Share & { readonly entry: Entry } =>
                one.entry !== undefined &&
                !one.entry.funnel &&
                (one.entry.plain ?? false) !== plain,
        );
    }

    // value: the table with no share of that port.
    without(of: number): Table {
        return this.#changed({ shares: this.shares.filter((one) => one.port !== of) });
    }

    // value: the table with that share, in the place of any share of its port, the shares in the order of their ports.
    with(shared: Share): Table {
        const shares = [...this.without(shared.port).shares, shared];
        return this.#changed({ shares: shares.toSorted((a, b) => a.port - b.port) });
    }

    // value: the table owing the network the removal of that entry.
    owing(entry: Entry): Table {
        return this.owed.some((one) => same(one, entry))
            ? this
            : this.#changed({ owed: [...this.owed, entry] });
    }

    // value: the table with that declaration, in the place of any declaration of its port.
    declaring(declared: Declared): Table {
        const kept = [...this.undeclaring(declared.port).declared, declared];
        return this.#changed({ declared: kept.toSorted((a, b) => a.port - b.port) });
    }

    // value: the table with no declaration of that port.
    undeclaring(of: number): Table {
        return this.#changed({ declared: this.declared.filter((one) => one.port !== of) });
    }

    // value: the same table, its private shares said served over plain http, or over https.
    served(plain: boolean): Table {
        return this.#changed({ plain });
    }

    // invariant: the table is written as Go wrote it: `plain` only when it is, then the shares, the declarations and
    // the entries owed, each field in Go's order, an entry's `plain` and a declaration's `url` only when said; what a
    // Mac carries last, and only when it carries any, so a table Go wrote reads and writes back as it was.
    toJSON(): unknown {
        return {
            ...(this.plain ? { plain: true } : {}),
            shares: this.shares.map((one) => ({
                port: one.port,
                to: one.to,
                link: one.link,
                ...(one.entry === undefined ? {} : { entry: written(one.entry) }),
            })),
            declared: this.declared.map((one) => ({
                port: one.port,
                via: one.via,
                ...(one.url === undefined || one.url === '' ? {} : { url: one.url }),
            })),
            owed: this.owed.map((one) => written(one)),
            ...(this.carried.length === 0
                ? {}
                : {
                      carried: this.carried.map((one) => ({
                          guest: one.guest,
                          entry: written(one.entry),
                      })),
                  }),
        };
    }

    #changed(changed: Fields): Table {
        return new Table({
            carried: changed.carried ?? this.carried,
            declared: changed.declared ?? this.declared,
            owed: changed.owed ?? this.owed,
            plain: changed.plain ?? this.plain,
            shares: changed.shares ?? this.shares,
        });
    }
}
