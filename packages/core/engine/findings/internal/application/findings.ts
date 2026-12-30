import { thisMac } from '../../../../extension/machine.ts';
import { reading } from '../../../../kernel/call/call.ts';
import type { Plan } from '../../../../kernel/call/call.ts';
import { steppingOf } from '../../../../kernel/call/stepping.ts';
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
import { counted, dropped, ranked, reported, runnable, unasked, unread } from '../domain/rank.ts';
import type { Draft } from '../domain/rank.ts';
import type { Cleared } from './cleared.ts';
import type { Book } from './gateway/book.ts';
import type { Digest } from './gateway/digest.ts';
import type { Mac } from './gateway/mac.ts';
import { identifier } from './identity.ts';
import type { Identify } from './identity.ts';
import { asked, judging } from './judging.ts';
import type { Check, Given, Judged, Lasting, Moving } from './judging.ts';
import { owned } from './owned.ts';
import type { Owned } from './owned.ts';
import { permitted } from './permitted.ts';
import { checked } from './reading.ts';
import { resting } from './resting.ts';
import type { Down } from './resting.ts';
import { intruded, triedBy } from './tried.ts';
import { Unwritten } from './unwritten.ts';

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
    readonly #checks: readonly Judged[];
    // value: the names of the machines that are there; none when no machinery gave any.
    readonly #machines: ((context: Context) => Promise<readonly string[]>) | undefined;
    // value: the other Macs that report what they need, in the order the link lists them, read again at each listing:
    // a Mac whose link closed, or whose channel of needs is off, reports nothing from then on.
    readonly #reporters: (() => readonly Reporter[]) | undefined;
    // value: the ids the owner cleared at this Mac.
    readonly #cleared: Cleared;
    // value: this Mac, whose permissions raise a need; none for a program that reads none.
    readonly #mac: Given | undefined;
    // value: the shelf of what each device tried, read at each use, and the book that names each; none if none is kept.
    readonly #shelf: (() => Shelf | undefined) | undefined;
    readonly #book: Book | undefined;
    // value: what draws the id of a need from what it says.
    readonly #identify: Identify;
    // value: the acts whose line may be missing from the journal, since the engine opened.
    readonly #unwritten = new Unwritten();
    readonly #owned: Owned | undefined;
    readonly #down: Down | undefined;
    // value: whether a machine is stopped now; none says none is.
    readonly #stopped: ((context: Context, machine: string) => Promise<boolean>) | undefined;

    constructor(given: {
        readonly book?: Book;
        readonly checks: readonly Check[];
        readonly cleared: Cleared;
        readonly clock?: undefined | { readonly now: () => Date };
        readonly digest: Digest;
        readonly down?: Down | undefined;
        readonly lasting?: Lasting | undefined;
        readonly mac?: Mac;
        readonly machines?: ((context: Context) => Promise<readonly string[]>) | undefined;
        readonly moving?: Moving | undefined;
        readonly owned?: Owned | undefined;
        readonly reporters?: (() => readonly Reporter[]) | undefined;
        readonly shelf?: (() => Shelf | undefined) | undefined;
        readonly stopped?: ((context: Context, machine: string) => Promise<boolean>) | undefined;
    }) {
        this.#checks = given.checks.map((check) => judging(check, given));
        this.#clock = given.clock;
        this.#machines = given.machines;
        this.#reporters = given.reporters;
        this.#cleared = given.cleared;
        this.#owned = given.owned;
        this.#mac = given.mac === undefined ? undefined : asked(given.mac, given.lasting);
        this.#shelf = given.shelf;
        this.#book = given.book;
        this.#identify = identifier(given.digest);
        this.#stopped = given.stopped;
        this.#down = given.down;
    }

    // invariant: the list is as old as the oldest answer it stands on, and says that date, never the one it was asked at.
    // invariant: a need cleared at this Mac leaves the list and every count, and is listed again, marked, only when
    // every need is asked for.
    async list(context: Context, input: ListInput): Promise<Needs> {
        const now = this.#clock?.now().getTime();
        const machines = await this.#listed(context);
        // invariant: the machines are read together, so one whose checks do not end holds back no other's.
        const read = await Promise.all(
            machines.map(async (machine) => await this.#of(context, machine)),
        );
        const needs = await this.#cleared.mark(context, [
            ...read.flatMap((one) => one.needs),
            ...(await this.#reported(context)),
        ]);
        const left = await this.#cleared.left(context, needs);
        return {
            needs: ranked(input.all === '' ? left : needs),
            counts: counted(machines, left),
            ...(now === undefined
                ? {}
                : { at: new Date(Math.min(now, ...read.map(({ at }) => at))).toISOString() }),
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

    // invariant: a need is found by reading every machine, a silent one to its limit, so an act that settles one lends the
    // engine's turn while it reads, and takes it back before it asks this Mac or writes.
    async fix(context: Context, input: NeedInput): Promise<Fixed> {
        const need = await steppingOf(context)(
            async (inside) => await this.#runnable(inside, input),
        );
        if (this.#mac === undefined) {
            throw new Error('the engine was handed no Mac to ask');
        }
        const says = await this.#mac.ask(context, need.fix?.arguments.permission ?? '');
        return { need: need.id, call: need.fix?.call ?? '', says };
    }

    // invariant: a need is cleared only at this Mac, by its id, and stays cleared while it says the same thing: a need
    // that changes has another id, and is listed again. A clear changes nothing on the machine or the Mac it is about.
    async clear(context: Context, input: NeedInput): Promise<ClearedNeed> {
        const need = await steppingOf(context)(async (inside) => await this.show(inside, input));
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
        const needs = await this.of(context, machine);
        return needs.length;
    }

    // value: the needs of one machine, ranked: the ones this Mac read of it and the owner did not clear.
    async of(context: Context, machine: string): Promise<readonly Need[]> {
        const { needs } = await this.#of(context, machine);
        return ranked(await this.#cleared.left(context, needs));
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
    // read on it while it is, so a fresh machine never says that its disk or a check could not be read. This Mac is
    // never stopped.
    async #of(
        context: Context,
        machine: string,
    ): Promise<{ readonly at: number; readonly needs: readonly Need[] }> {
        if (machine !== thisMac && (await this.#stopped?.(context, machine)) === true) {
            const needs = await resting(context, machine, this.#down);
            return {
                at: Number.POSITIVE_INFINITY,
                needs: needs.map((one) => this.#identify(one)),
            };
        }
        // invariant: the checks of a machine are read together, so those with no word yet share one look at the machines.
        const read = await Promise.all(
            this.#checks.map(async (check) => await checked(context, machine, check)),
        );
        const drafts = read.flatMap((one) => one.drafts);
        if (machine === thisMac) {
            read.push(await permitted(context, this.#mac));
            drafts.push(
                ...(read.at(-1)?.drafts ?? []),
                ...(await owned(context, this.#owned)),
                ...(await intruded(context, this.#shelf, this.#book)),
                ...this.#unwritten.needs(context),
            );
        }
        return {
            at: Math.min(...read.map(({ at }) => at)),
            needs: drafts.map((draft) => this.#identify(draft)),
        };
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
