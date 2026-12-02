import { thisMac } from '../../../../extension/machine.ts';
import { reading } from '../../../../kernel/call/call.ts';
import type { Plan } from '../../../../kernel/call/call.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { declare, kept, open } from '../../../../kernel/record/record.ts';
import type { Book as Kept, Move, Shelf } from '../../../../kernel/record/record.ts';
import { admittedFor } from '../../../device/contract/presented.ts';
import type { Row } from '../../../device/contract/device.ts';
import { clearanceDocument, noNeed, unread as unreadMode } from '../../contract/findings.ts';
import type { Cleared as ClearedNeed, Fixed, ListInput, Need, NeedInput, Needs } from '../../contract/findings.ts';
import {
    bad,
    counted,
    dropped,
    found,
    identified,
    ranked,
    reported,
    runnable,
    unasked,
    unread,
    warn,
} from '../domain/rank.ts';
import type { Book } from './gateway/book.ts';
import type { Mac, Permission } from './gateway/mac.ts';
import { intruded, triedBy } from './tried.ts';

// value: what one check found on a machine: what it says, and the repair.
export type Found = { readonly repair: string; readonly says: string };

// value: a check a part of the program gave, read on a machine by its name.
export type Check = {
    readonly name: string;
    readonly read: (context: Context, machine: string) => Promise<readonly Found[]>;
};

// value: another Mac, as the link gives it: its name, and the needs it reports, as it wrote them.
export type Reporter = {
    readonly mac: string;
    readonly read: (context: Context) => Promise<readonly Need[]>;
};

type Clearance = {
    readonly check?: string;
    readonly from?: string;
    readonly machine?: string;
    readonly says: string;
};

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// value: the store of the clears, one row per need the owner cleared at this Mac, under its id. Only the owner can
// clear one again, so a reset never reaches it.
export const clearedStore = declare('findings.cleared', kept, clearanceDocument);

function clearedOf(clearance: Clearance): Uint8Array {
    return encoder.encode(
        JSON.stringify({
            kind: clearanceDocument.kind,
            says: clearance.says,
            ...(clearance.from === undefined || clearance.from === '' ? {} : { from: clearance.from }),
            ...(clearance.machine === undefined || clearance.machine === '' ? {} : { machine: clearance.machine }),
            ...(clearance.check === undefined || clearance.check === '' ? {} : { check: clearance.check }),
        }),
    );
}

function clearanceOf(document: Uint8Array): Clearance | undefined {
    try {
        const read: unknown = JSON.parse(decoder.decode(document));
        if (typeof read !== 'object' || read === null) {
            return undefined;
        }
        const text = (key: string): string => {
            const held: unknown = Object.entries(read).find(([name]) => name === key)?.[1];
            return typeof held === 'string' ? held : '';
        };
        return { check: text('check'), from: text('from'), machine: text('machine'), says: text('says') };
    } catch {
        return undefined;
    }
}

// invariant: a machine of this Mac renamed takes every clear of a need this Mac read of it, each under the id the
// same need has under the new name, so a need cleared stays cleared, and a machine that takes the old name later
// finds none of them cleared. A clear of another Mac's need, or one kept before a clear named its machine, is left.
export function carried(from: string, to: string): Move {
    return {
        row: (key, document) => {
            const clearance = clearanceOf(document);
            if (clearance === undefined || clearance.from !== thisMac || clearance.machine !== from) {
                return [key, document, false];
            }
            const need = identified({
                check: clearance.check ?? '',
                cleared: false,
                from: thisMac,
                machine: to,
                repair: '',
                says: clearance.says,
                tone: '',
                unread: false,
            });
            return [need.id, clearedOf({ ...clearance, machine: to }), true];
        },
        store: clearedStore.name,
    };
}

// value: the ids the owner cleared at this Mac, kept in the memory, so a clear outlives the engine.
export class Cleared {
    readonly #book: Kept<Clearance>;

    constructor(shelf: Shelf) {
        this.#book = open(clearedStore, clearanceDocument, shelf);
    }

    async add(context: Context, need: Need): Promise<void> {
        await this.#book.put(
            context,
            need.id,
            clearedOf({ check: need.check, from: need.from, machine: need.machine, says: need.says }),
        );
    }

    // invariant: a clear that cannot be read hides nothing: a store that cannot be listed, and a row that no longer
    // fits, clear no need, so every need stays listed.
    async ids(context: Context): Promise<readonly string[]> {
        try {
            const [entries] = await this.#book.list(context);
            return entries.map((entry) => entry.key);
        } catch {
            return [];
        }
    }

    async mark(context: Context, needs: readonly Need[]): Promise<readonly Need[]> {
        const ids = await this.ids(context);
        return needs.map((need) => ({ ...need, cleared: ids.includes(need.id) }));
    }

    async left(context: Context, needs: readonly Need[]): Promise<readonly Need[]> {
        const ids = await this.ids(context);
        return needs.filter((need) => !ids.includes(need.id));
    }
}

// value: the tone and the words of the need a permission raises by its state: refused, or never asked; none else.
function raised(permission: Permission): readonly [tone: string, says: string] | undefined {
    switch (permission.state) {
        case 'missing': {
            return [bad, `${permission.name} is refused to Spwn, which needs it: ${permission.reason}`];
        }
        case 'not-asked': {
            return [warn, `${permission.name} was never asked of this Mac, and Spwn needs it: ${permission.reason}`];
        }
        default: {
            return undefined;
        }
    }
}

function names(reporters: readonly Reporter[]): readonly string[] {
    return reporters.map((reporter) => reporter.mac);
}

export class Findings {
    // invariant: every check the program was given is read on every machine that is there, in the order it was
    // given; none is known here by name.
    readonly #checks: readonly Check[];
    // value: the names of the machines that are there; none when no space gave any.
    readonly #machines: ((context: Context) => Promise<readonly string[]>) | undefined;
    // value: the other Macs that report what they need, in the order the link lists them, read again at each listing:
    // a Mac whose link closed, or whose channel of needs is off, reports nothing from then on.
    readonly #reporters: (() => readonly Reporter[]) | undefined;
    // value: the ids the owner cleared at this Mac.
    readonly #cleared: Cleared;
    // value: this Mac, whose permissions raise a need; none for a program that reads none.
    readonly #mac: Mac | undefined;
    // value: the shelf of the memory, read at each use since the engine opens it once the parts are composed, which
    // keeps what each device tried; and the book that names each device. None for a program that keeps none.
    readonly #shelf: (() => Shelf | undefined) | undefined;
    readonly #book: Book | undefined;

    constructor(given: {
        readonly book?: Book;
        readonly checks: readonly Check[];
        readonly cleared: Cleared;
        readonly mac?: Mac;
        readonly machines?: ((context: Context) => Promise<readonly string[]>) | undefined;
        readonly reporters?: (() => readonly Reporter[]) | undefined;
        readonly shelf?: (() => Shelf | undefined) | undefined;
    }) {
        this.#checks = given.checks;
        this.#machines = given.machines;
        this.#reporters = given.reporters;
        this.#cleared = given.cleared;
        this.#mac = given.mac;
        this.#shelf = given.shelf;
        this.#book = given.book;
    }

    // invariant: a need cleared at this Mac leaves the list and every count, and is listed again, marked, only when
    // every need is asked for.
    async list(context: Context, input: ListInput): Promise<Needs> {
        const machines = await this.#listed(context);
        const read: Need[] = [];
        for (const machine of machines) {
            read.push(...(await this.#of(context, machine)));
        }
        const needs = await this.#cleared.mark(context, [...read, ...(await this.#reported(context))]);
        const left = await this.#cleared.left(context, needs);
        return { needs: ranked(input.all === '' ? left : needs), counts: counted(machines, left) };
    }

    async show(context: Context, input: NeedInput): Promise<Need> {
        const listed = await this.list(context, { all: 'true' });
        const need = listed.needs.find((one) => one.id === input.id);
        if (need === undefined) {
            throw noNeed.of(input.id);
        }
        return need;
    }

    async plan(context: Context, input: NeedInput): Promise<Plan> {
        const need = await this.#runnable(reading(context), input);
        return {
            steps: [
                `ask this Mac for ${need.fix?.arguments.permission ?? ''}: open the place of System Settings where it is given`,
            ],
            writes: [],
        };
    }

    async fix(context: Context, input: NeedInput): Promise<Fixed> {
        const need = await this.#runnable(context, input);
        if (this.#mac === undefined) {
            throw new Error('the engine was handed no Mac to ask');
        }
        const says = await this.#mac.ask(context, need.fix?.arguments.permission ?? '');
        return { need: need.id, call: need.fix?.call ?? '', says };
    }

    // invariant: a need is cleared only at this Mac, by its id, and stays cleared while it says the same thing: a need
    // that changes has another id, and is listed again. A clear changes nothing on the machine or the Mac it is about.
    async clear(context: Context, input: NeedInput): Promise<ClearedNeed> {
        const need = await this.show(context, input);
        await this.#cleared.add(context, need);
        return { need: need.id };
    }

    async clearPlan(context: Context, input: NeedInput): Promise<Plan> {
        const need = await this.show(reading(context), input);
        return {
            steps: [`clear ${need.id} from the list of this Mac, until it says something else: ${need.says}`],
            writes: [],
        };
    }

    // value: how many needs one machine has, for the tree that shows it beside the machine: the ones not cleared.
    async count(context: Context, machine: string): Promise<number> {
        return (await this.#cleared.left(context, await this.#of(context, machine))).length;
    }

    // value: the needs of one machine, ranked, for the overview of that machine: the ones this Mac read of it and the
    // owner did not clear.
    async of(context: Context, machine: string): Promise<readonly Need[]> {
        return ranked(await this.#cleared.left(context, await this.#of(context, machine)));
    }

    async tried(context: Context, device: Row): Promise<void> {
        await triedBy(context, this.#shelf, device);
    }

    async #listed(context: Context): Promise<readonly string[]> {
        if (this.#machines === undefined) {
            return [];
        }
        return await this.#machines(context).catch((error: unknown) => {
            throw unreadMode.because('the machines', error);
        });
    }

    async #of(context: Context, machine: string): Promise<readonly Need[]> {
        const needs: Need[] = [];
        for (const check of this.#checks) {
            try {
                const read = await check.read(context, machine);
                needs.push(...read.map((one) => found(machine, check.name, one.says, one.repair)));
            } catch (error) {
                needs.push(unread(machine, check.name, error));
            }
        }
        if (machine === thisMac) {
            needs.push(...(await this.#given(context)), ...(await intruded(context, this.#shelf, this.#book)));
        }
        return needs;
    }

    // invariant: a permission raises a need only from what it was read to be: one the work needs that this Mac
    // refused is `bad`, one it needs that macOS never asked is `warn`, each fixed by asking it here; one that is given,
    // one the work can do without, and one that could not be read raise none, since nothing was read that this Mac
    // must do. A list that cannot be read at all is a need, never a silence.
    async #given(context: Context): Promise<readonly Need[]> {
        if (this.#mac === undefined) {
            return [];
        }
        let permissions: Awaited<ReturnType<Mac['permissions']>>;
        try {
            permissions = await this.#mac.permissions(context);
        } catch (error) {
            return [unread(thisMac, 'permissions', error)];
        }
        return permissions.flatMap((permission) => {
            const said = raised(permission);
            if (!permission.required || said === undefined) {
                return [];
            }
            const [tone, says] = said;
            return [
                identified({
                    check: 'permissions',
                    cleared: false,
                    fix: { arguments: { permission: permission.name }, call: 'permissions.ask' },
                    from: thisMac,
                    machine: thisMac,
                    repair: `give it in System Settings, ${permission.place}, or press Ask`,
                    says,
                    tone,
                    unread: false,
                }),
            ];
        });
    }

    // invariant: a Mac that asks over the link is answered this Mac's own needs alone, never what another Mac
    // reported here: no Mac relays a third Mac's needs, and two Macs that list each other's needs ask each other once.
    // Every other Mac this one knows, dialed or only paired in its book, is outside a reporter's scope; a book that
    // cannot be read is a need of this Mac, never a silence.
    async #reported(context: Context): Promise<readonly Need[]> {
        if (admittedFor(context) !== undefined || this.#reporters === undefined) {
            return [];
        }
        const reporters = this.#reporters();
        const needs: Need[] = [];
        const paired: string[] = [];
        if (this.#book !== undefined && reporters.length > 0) {
            try {
                paired.push(...(await this.#book.devices(context)).map((device) => device.name));
            } catch (error) {
                needs.push(unread(thisMac, 'devices', error));
            }
        }
        for (const reporter of reporters) {
            let said: readonly Need[];
            try {
                said = await reporter.read(context);
            } catch (error) {
                needs.push(unasked(reporter.mac, error));
                continue;
            }
            const others = [...new Set([...names(reporters), ...paired])].filter((other) => other !== reporter.mac);
            const kept = said.flatMap((one) => reported(reporter.mac, others, one) ?? []);
            needs.push(...kept);
            if (kept.length < said.length) {
                needs.push(dropped(reporter.mac, said.length - kept.length));
            }
        }
        return needs;
    }

    // invariant: a need is fixed only through the closed list, by the call this Mac's own read gave it; one another Mac
    // reported, and one fixed by hand, are refused before anything runs.
    async #runnable(context: Context, input: NeedInput): Promise<Need> {
        const need = await this.show(context, input);
        const refused = runnable(need);
        if (refused !== undefined) {
            throw refused;
        }
        return need;
    }
}
