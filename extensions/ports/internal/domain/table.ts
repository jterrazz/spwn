import { same } from './ports.ts';
import type { Declared, Entry, Share } from './ports.ts';

type Fields = {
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
// sharing that the network did not take back yet.
export class Table {
    readonly plain: boolean;
    readonly shares: readonly Share[];
    readonly declared: readonly Declared[];
    readonly owed: readonly Entry[];

    constructor(given: Fields = {}) {
        this.plain = given.plain ?? false;
        this.shares = given.shares ?? [];
        this.declared = given.declared ?? [];
        this.owed = given.owed ?? [];
    }

    // value: the share of that port, and none when none is kept.
    share(of: number): Share | undefined {
        return this.shares.find((one) => one.port === of);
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
    // the entries owed, each field in Go's order, an entry's `plain` and a declaration's `url` only when said.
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
        };
    }

    #changed(changed: Fields): Table {
        return new Table({
            declared: changed.declared ?? this.declared,
            owed: changed.owed ?? this.owed,
            plain: changed.plain ?? this.plain,
            shares: changed.shares ?? this.shares,
        });
    }
}
