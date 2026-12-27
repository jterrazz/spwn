import { bind, bindPlan } from '../../kernel/call/call.ts';
import type { Handler, Router } from '../../kernel/call/call.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import { inProcess } from '../../kernel/record/process.ts';
import type { Move, Shelf } from '../../kernel/record/record.ts';
import type { Row } from '../device/contract/device.ts';
import { clear, fixing, list, show } from './contract/findings.ts';
import type { Need } from './contract/findings.ts';
import { carriedBy, Cleared } from './internal/application/cleared.ts';
import { Findings as Held } from './internal/application/findings.ts';
import type { Reporter } from './internal/application/findings.ts';
import { identifier } from './internal/application/identity.ts';
import type { Check, Found, Lasting } from './internal/application/judging.ts';
import type { Owned } from './internal/application/owned.ts';
import type { Down } from './internal/application/resting.ts';
import { sha256 } from './internal/infrastructure/digest/sha256.ts';
import { Book } from './internal/infrastructure/peers/book.ts';
import { Mac } from './internal/infrastructure/peers/mac.ts';

// value: what one check found on a machine, as the engine hands it: what it says, and the repair; a check a part of
// the program gave, its name and its read on a machine by name; and another Mac that reports what it needs, as the
// link hands it: its name, and its read of `needs.list` there.
export type { Check, Found, Lasting, Reporter };

// value: what the keys of the checks of one machine end with, by which the engine finds them.
export { madeAt } from './internal/application/judging.ts';

// value: the store of what each device tried, which the engine hands the memory with every store a brick declares.
export { store } from './internal/application/tried.ts';

// value: the store the clears are kept in, which the engine opens with the memory.
export { clearedStore } from './internal/application/cleared.ts';

// value: what a machine deleted takes of the clears: every need this Mac read of it and the owner cleared.
export { unnamed } from './internal/application/cleared.ts';

// value: what a machine renamed takes of the clears: every need this Mac read of it and the owner cleared, under the
// id the same need has under the new name.
export function carried(from: string, to: string): Move {
    return carriedBy(identifier(sha256), from, to);
}

// value: the names of the machines that are there.
export type Machines = (context: Context) => Promise<readonly string[]>;

// value: what the engine collected: every check a part gave, the names of the machines that are there, the program's
// own list of calls, on which this Mac's permissions are asked and its book of devices is read, none for a program
// that reads none, the other Macs that report, as the link lists them at each reading: none with no link, and the
// shelf of the memory, read at each use, which keeps what each device tried and what the owner cleared: with none,
// nothing is kept of what was tried, and a clear lasts the process alone; the engine's clock, which dates a listing;
// and whether a machine is stopped now, or is being started or stopped, none saying none is.
export type Given = {
    readonly checks?: readonly Check[];
    // value: what the engine finds wrong of itself; none for a program that is no engine.
    readonly owned?: Owned;
    readonly clock?: { readonly now: () => Date };
    // value: what a stopped machine that should run needs of its owner; none says it needs nothing.
    readonly down?: Down | undefined;
    // value: what keeps the last word of each check, for the needs to be judged from; none reads each at each listing.
    readonly lasting?: Lasting;
    readonly machines?: Machines;
    readonly moving?: (machine: string) => boolean;
    readonly peers?: Router;
    readonly reporters?: () => readonly Reporter[];
    readonly shelf?: () => Shelf;
    readonly stopped?: (context: Context, machine: string) => Promise<boolean>;
};

// value: the brick as the engine holds it: its calls, the count of what one machine needs, which the engine hands to
// the tree, the needs this Mac read of one machine, ranked, which it hands to the overview, and what the link tells
// it a device tried.
export type Findings = {
    readonly calls: readonly Handler[];
    readonly count: (context: Context, machine: string) => Promise<number>;
    readonly of: (context: Context, machine: string) => Promise<readonly Need[]>;
    readonly tried: (context: Context, device: Row) => Promise<void>;
    // value: what the engine tells of an act that ended and whose line may be missing from the journal.
    readonly unwritten: (name: string, done: boolean) => void;
};

// value: the memory as the engine hands it once it is open, which the brick is composed before.
function lazy(shelf: () => Shelf): Shelf {
    return {
        all: async (context) => await shelf().all(context),
        amend: async (context, store, key, change) => {
            await shelf().amend(context, store, key, change);
        },
        delete: async (context, store, key) => {
            await shelf().delete(context, store, key);
        },
        empty: async (context, ...stores) => {
            await shelf().empty(context, ...stores);
        },
        get: async (context, store, key) => await shelf().get(context, store, key),
        list: async (context, store) => await shelf().list(context, store),
        put: async (context, store, key, document) => {
            await shelf().put(context, store, key, document);
        },
        rekey: async (context, moves) => {
            await shelf().rekey(context, moves);
        },
    };
}

// invariant: the brick is handed every check the program was given and names none of them: the one list of what
// needs the owner, its rank and its counts are built from that alone, with what this Mac gives Spwn and what the other
// Macs report.
export function compose(given: Given): Findings {
    const findings = new Held({
        checks: given.checks ?? [],
        clock: given.clock,
        owned: given.owned,
        cleared: new Cleared(given.shelf === undefined ? inProcess() : lazy(given.shelf)),
        digest: sha256,
        down: given.down,
        lasting: given.lasting,
        machines: given.machines,
        moving: given.moving,
        reporters: given.reporters,
        shelf: given.shelf,
        stopped: given.stopped,
        ...(given.peers === undefined
            ? {}
            : { book: new Book(given.peers), mac: new Mac(given.peers) }),
    });
    return {
        calls: [
            bind(list, async (context, input) => await findings.list(context, input)),
            bind(show, async (context, input) => await findings.show(context, input)),
            bindPlan(
                fixing,
                async (context, input) => await findings.fix(context, input),
                async (context, input) => await findings.plan(context, input),
            ),
            bindPlan(
                clear,
                async (context, input) => await findings.clear(context, input),
                async (context, input) => await findings.clearPlan(context, input),
            ),
        ],
        count: async (context, machine) => await findings.count(context, machine),
        of: async (context, machine) => await findings.of(context, machine),
        tried: async (context, device) => {
            await findings.tried(context, device);
        },
        unwritten: (name, done) => {
            findings.unwritten(name, done);
        },
    };
}
