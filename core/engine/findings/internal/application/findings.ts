import { thisMac } from '../../../../extension/machine.ts';
import { reading } from '../../../../kernel/call/call.ts';
import type { Plan } from '../../../../kernel/call/call.ts';
import { asReading } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Shelf } from '../../../../kernel/record/record.ts';
import type { Row } from '../../../device/contract/device.ts';
import { admittedFor } from '../../../device/contract/presented.ts';
import { ambiguous, noNeed, unread as unreadMode } from '../../contract/findings.ts';
import type {
    Cleared as ClearedNeed,
    Fixed,
    ListInput,
    Need,
    NeedInput,
    Needs,
} from '../../contract/findings.ts';
import {
    counted,
    dropped,
    found,
    ranked,
    reported,
    runnable,
    unasked,
    unread,
} from '../domain/rank.ts';
import type { Draft } from '../domain/rank.ts';
import type { Cleared } from './cleared.ts';
import type { Book } from './gateway/book.ts';
import type { Digest } from './gateway/digest.ts';
import type { Mac } from './gateway/mac.ts';
import { identifier } from './identity.ts';
import type { Identify } from './identity.ts';
import { permitted } from './permitted.ts';
import { resting } from './resting.ts';
import type { Down } from './resting.ts';
import { intruded, triedBy } from './tried.ts';
import { Unwritten } from './unwritten.ts';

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

function names(reporters: readonly Reporter[]): readonly string[] {
    return reporters.map((reporter) => reporter.mac);
}

export class Findings {
    // value: the engine's clock, which dates a listing; none dates nothing.
    readonly #clock: undefined | { readonly now: () => Date };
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
    // value: what draws the id of a need from what it says.
    readonly #identify: Identify;
    // value: the acts whose line may be missing from the journal, since the engine opened.
    readonly #unwritten = new Unwritten();
    // value: whether a machine is stopped now; none says none is.
    readonly #down: Down | undefined;
    readonly #stopped: ((context: Context, machine: string) => Promise<boolean>) | undefined;

    constructor(given: {
        readonly book?: Book;
        readonly checks: readonly Check[];
        readonly cleared: Cleared;
        readonly clock?: undefined | { readonly now: () => Date };
        readonly digest: Digest;
        readonly down?: Down | undefined;
        readonly mac?: Mac;
        readonly machines?: ((context: Context) => Promise<readonly string[]>) | undefined;
        readonly reporters?: (() => readonly Reporter[]) | undefined;
        readonly shelf?: (() => Shelf | undefined) | undefined;
        readonly stopped?: ((context: Context, machine: string) => Promise<boolean>) | undefined;
    }) {
        this.#checks = given.checks;
        this.#clock = given.clock;
        this.#machines = given.machines;
        this.#reporters = given.reporters;
        this.#cleared = given.cleared;
        this.#mac = given.mac;
        this.#shelf = given.shelf;
        this.#book = given.book;
        this.#identify = identifier(given.digest);
        this.#stopped = given.stopped;
        this.#down = given.down;
    }

    // invariant: a need cleared at this Mac leaves the list and every count, and is listed again, marked, only when
    // every need is asked for.
    async list(context: Context, input: ListInput): Promise<Needs> {
        const at = this.#clock?.now().toISOString();
        const machines = await this.#listed(context);
        const read: Need[] = [];
        for (const machine of machines) {
            read.push(...(await this.#of(context, machine)));
        }
        const needs = await this.#cleared.mark(context, [
            ...read,
            ...(await this.#reported(context)),
        ]);
        const left = await this.#cleared.left(context, needs);
        return {
            needs: ranked(input.all === '' ? left : needs),
            counts: counted(machines, left),
            ...(at === undefined ? {} : { at }),
        };
    }

    // invariant: an id names one need or none: an id two needs share, however they came to share it, is refused, so a
    // call never takes one of them for the other.
    async show(context: Context, input: NeedInput): Promise<Need> {
        const listed = await this.list(context, { all: 'true' });
        const held = listed.needs.filter((one) => one.id === input.id);
        const [need] = held;
        if (need === undefined) {
            throw noNeed.of(input.id);
        }
        if (held.length > 1) {
            throw ambiguous.of(
                `${input.id}: ${held.map((one) => `${one.from} ${one.machine}, ${one.check}`).join('; ')}`,
            );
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
            steps: [
                `clear ${need.id} from the list of this Mac, until it says something else: ${need.says}`,
            ],
            writes: [],
        };
    }

    // value: how many needs one machine has, for the tree that shows it beside the machine: the ones not cleared.
    async count(context: Context, machine: string): Promise<number> {
        const left = await this.#cleared.left(context, await this.#of(context, machine));
        return left.length;
    }

    // value: the needs of one machine, ranked: the ones this Mac read of it and the owner did not clear.
    async of(context: Context, machine: string): Promise<readonly Need[]> {
        return ranked(await this.#cleared.left(context, await this.#of(context, machine)));
    }

    async tried(context: Context, device: Row): Promise<void> {
        await triedBy(context, this.#shelf, device);
    }

    unwritten(name: string, done: boolean): void {
        this.#unwritten.add(name, done);
    }

    async #listed(context: Context): Promise<readonly string[]> {
        if (this.#machines === undefined) {
            return [];
        }
        return await this.#machines(context).catch((error: unknown) => {
            throw unreadMode.because('the machines', error);
        });
    }

    // invariant: a machine stopped needs nothing of its owner but to run when it is kept so (`resting`): no check is
    // read on it while it is (plan amendment 140 (c)), so a fresh machine never says that its disk or a check could not
    // be read. This Mac is never stopped. A check is a reading: what it runs on a guest is given `readingTime`, and
    // refused at once while its agent is silent.
    async #of(context: Context, machine: string): Promise<readonly Need[]> {
        if (machine !== thisMac && (await this.#stopped?.(context, machine)) === true) {
            const needs = await resting(context, machine, this.#down);
            return needs.map((one) => this.#identify(one));
        }
        const drafts: Draft[] = [];
        for (const check of this.#checks) {
            try {
                const read = await check.read(asReading(context), machine);
                drafts.push(...read.map((one) => found(machine, check.name, one.says, one.repair)));
            } catch (error) {
                drafts.push(unread(machine, check.name, error));
            }
        }
        if (machine === thisMac) {
            drafts.push(
                ...(await permitted(context, this.#mac)),
                ...(await intruded(context, this.#shelf, this.#book)),
                ...this.#unwritten.needs(context),
            );
        }
        return drafts.map((draft) => this.#identify(draft));
    }

    async #paired(context: Context, drafts: Draft[]): Promise<readonly string[]> {
        try {
            const devices = await this.#book?.devices(context);
            return (devices ?? []).map((device) => device.name);
        } catch (error) {
            drafts.push(unread(thisMac, 'devices', error));
            return [];
        }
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
        const drafts: Draft[] = [];
        const paired = reporters.length > 0 ? await this.#paired(context, drafts) : [];
        for (const reporter of reporters) {
            let said: readonly Need[];
            try {
                said = await reporter.read(context);
            } catch (error) {
                drafts.push(unasked(reporter.mac, error));
                continue;
            }
            const others = [...new Set([...names(reporters), ...paired])].filter(
                (other) => other !== reporter.mac,
            );
            const kept = said.flatMap((one) => reported(reporter.mac, others, one) ?? []);
            drafts.push(...kept);
            if (kept.length < said.length) {
                drafts.push(dropped(reporter.mac, said.length - kept.length));
            }
        }
        return drafts.map((draft) => this.#identify(draft));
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
