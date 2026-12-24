import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import { machines as machineSpace } from '../../../../kernel/page/navigation.ts';
import type { Entry, Place } from '../../../../kernel/page/navigation.ts';
import {
    absent,
    answered,
    back,
    everywhere,
    group,
    inbox,
    listed,
    machineMarked,
    machinePlace,
    macMarked,
    navigation,
    place,
    refusal,
    waiting,
} from '../../../../kernel/page/page.ts';
import type { Document, Read, Navigation as Tree } from '../../../../kernel/page/page.ts';
import { unread, unsound } from '../../contract/navigation.ts';
import type { Asked, Pages } from '../../contract/navigation.ts';
import { first, fleet, fleetParsed, named, openedParsed, parsed } from '../domain/name.ts';
import { across } from './across.ts';
import { homeBack, homeOf } from './home.ts';
import { machinesRefused, sounded } from './refused.ts';
import type { Remedy } from './refused.ts';
import { isOn, spaceOf } from './shown.ts';
import type { Shown } from './shown.ts';
import {
    emptyTrees,
    everyPage,
    fleetRefused,
    fleetTitle,
    fleetUnread,
    isAcross,
    machineEntry,
    openingPage,
    spacedPage,
} from './tree.ts';

// value: what listing the machines gave: the names that are there, or the refusal that said why the others could not be
// named beside the names that are there whatever they answer.
type There =
    | { readonly error: unknown; readonly names: readonly string[]; readonly refused: true }
    | { readonly names: readonly string[]; readonly refused: false };

function pageOf(name: string, document: Document | undefined, error: unknown): Read {
    if (error === undefined && document !== undefined) {
        return answered({ document });
    }
    const refused = held(error);
    if (refused !== undefined) {
        return refusal({ marked: refused.mode.code, why: refused.mode.when });
    }
    throw unsound.because(name, error);
}

async function readOf(name: string, reads: () => Promise<Document>): Promise<Read> {
    const read = await reads()
        .then((document) => ({ document, error: undefined }))
        .catch((error: unknown) => ({ document: undefined, error }));
    return pageOf(name, read.document, read.error);
}

async function onOf(context: Context, shown: Shown, names: readonly string[]): Promise<string[]> {
    const on: string[] = [];
    for (const machine of names) {
        if (await isOn(shown, context, machine)) {
            on.push(machine);
        }
    }
    return on;
}

export class Navigation {
    // invariant: the pages are listed as the parts gave them; none is known here by name. A page of the Agent or OS
    // space is no page of beta 1.0 (DECISIONS "beta 1.0 is the Machine domain alone"): it is in no tree and no list,
    // and its name reads absent.
    readonly #pages: readonly Shown[];
    // value: the names of the machines that are there; none when no space gave any.
    readonly #machines: ((context: Context) => Promise<readonly string[]>) | undefined;
    // value: the machines named whatever the names answer, beside a refusal of the others; none by default.
    readonly #here: readonly string[];
    // value: how many things one machine needs from its owner; none when nothing counts them.
    readonly #needs: ((context: Context, machine: string) => Promise<number>) | undefined;
    // value: what reads the page of the place of one machine, the one its entry opens; none when no space gives one.
    readonly #place: ((context: Context, machine: string) => Promise<Document>) | undefined;
    // value: the judge of a refusal of the machines, asked only where the machines could not be listed; none by
    // default, so no read carries a remedy.
    readonly #remedy: Remedy | undefined;
    // value: the title the entry of a machine says; none by default, so every entry says its machine's name.
    readonly #titled:
        | ((context: Context, machine: string) => Promise<string | undefined>)
        | undefined;

    constructor(given: {
        readonly here?: readonly string[];
        readonly machines?: (context: Context) => Promise<readonly string[]>;
        readonly needs?: (context: Context, machine: string) => Promise<number>;
        readonly pages: readonly Shown[];
        readonly place?: (context: Context, machine: string) => Promise<Document>;
        readonly remedy?: Remedy;
        readonly titled?: (context: Context, machine: string) => Promise<string | undefined>;
    }) {
        this.#pages = given.pages.filter((shown) => spaceOf(shown) === machineSpace);
        this.#machines = given.machines;
        this.#here = given.here ?? [];
        this.#needs = given.needs;
        this.#place = given.place;
        this.#remedy = given.remedy;
        this.#titled = given.titled;
    }

    // invariant: the tree is built from what the parts gave and from the machines that are there, and it never fails
    // on what could not be read: machines that were not listed are a group that says why, after the group of the ones
    // there whatever the others answer, when there are any. A machine that needs its owner says how many things beside
    // its entry, urgent, and is an entry of the inbox, which opens its place. A machine always there, This Mac on a Mac,
    // is marked as a Mac; every other is a machine a Mac runs, each marked by the next colour, nested (D23). An entry
    // says the title its machine is given, the name the first run gave This Mac, and opens it by its own name (F3).
    async tree(context: Context): Promise<Tree> {
        const there = await this.#listed(context);
        if (there.refused && there.names.length === 0) {
            return sounded(fleetUnread(this.#pages, there.error, this.#remedy?.(there.error)));
        }
        const trees = emptyTrees();
        openingPage(this.#pages, trees);
        const entries: Entry[] = [];
        const needs: Entry[] = [];
        const places: Place[] = [];
        let waits = 0;
        let guests = 0;
        for (const machine of there.names) {
            const count = this.#needs === undefined ? 0 : await this.#needs(context, machine);
            const mac = this.#here.includes(machine);
            const title = await this.#titled?.(context, machine);
            const marked = mac ? macMarked : machineMarked(guests);
            const opens = machineEntry(machine, count, marked, title);
            guests += mac ? 0 : 1;
            if (count > 0) {
                needs.push(opens);
                waits += count;
            }
            entries.push(opens);
            const groups = await homeOf(this.#pages, context, machine);
            places.push(
                place({ back: back({ label: homeBack, page: first }), entry: opens, groups }),
            );
        }
        trees.machine.push(group({ entries, title: fleetTitle }));
        if (there.refused) {
            trees.machine.push(fleetRefused(there.error, this.#remedy?.(there.error)));
        }
        spacedPage(this.#pages, trees);
        everyPage(this.#pages, trees);
        const built = navigation({
            ...trees,
            inbox: inbox({ needs }),
            places,
            waiting: waiting({ inbox: waits }),
        });
        return sounded(built);
    }

    // invariant: a page is listed when it can be read: a page of a space its brick answers, once; a page of blocks,
    // once per machine that is there and where its part is on.
    async list(context: Context): Promise<Pages> {
        const there = await this.#listed(context);
        if (there.refused && there.names.length === 0) {
            throw unread.because('the machines', there.error);
        }
        const pages = this.#pages
            .filter((shown) => shown.every !== undefined || shown.whole !== undefined)
            .map((shown) => listed({ page: fleet(spaceOf(shown), shown.id), title: shown.title }));
        for (const machine of there.names) {
            if (this.#place !== undefined) {
                pages.push(listed({ page: machinePlace(machine), title: machine }));
            }
            for (const shown of this.#pages) {
                if (shown.read !== undefined && (await isOn(shown, context, machine))) {
                    pages.push(listed({ page: named(machine, shown.id), title: shown.title }));
                }
            }
        }
        return { pages };
    }

    // invariant: a read of a page always answers a state. A name this build did not write, a page whose body is code,
    // and a page of a machine that is not there, are absent, so a part is asked of a machine listed alone; machines
    // that could not be listed are the answer `unread`; a refusal of the part that was asked is the answer `unread`,
    // with its code and its sentence; only a document that is not sound fails the call.
    async page(context: Context, input: Asked): Promise<Read> {
        const [space, id, isFleet] = fleetParsed(input.page);
        if (isFleet) {
            return await this.#fleet(context, space, id, input);
        }
        const [listSpace, listId, opened, isOpened] = openedParsed(input.page);
        if (isOpened) {
            const whole = this.#pages.find(
                (shown) =>
                    shown.id === listId &&
                    spaceOf(shown) === listSpace &&
                    shown.opens === true &&
                    shown.whole !== undefined,
            )?.whole;
            return whole === undefined
                ? absent()
                : await readOf(input.page, async () => await whole(context, opened));
        }
        const [machine, pageId, known] = parsed(input.page);
        const reads = this.#pages.find((shown) => shown.id === pageId)?.read;
        if (!known || reads === undefined) {
            return absent();
        }
        const there = await this.#listed(context);
        if (!there.names.includes(machine)) {
            return there.refused ? machinesRefused(there.error, this.#remedy) : absent();
        }
        return await readOf(input.page, async () => await reads(context, machine, input.span));
    }

    async #listed(context: Context): Promise<There> {
        if (this.#machines === undefined) {
            return { names: [], refused: false };
        }
        return await this.#machines(context)
            .then((names): There => ({ names, refused: false }))
            .catch((error: unknown): There => ({ error, names: this.#here, refused: true }));
    }

    // invariant: a page of every machine is read over the scope asked: every machine there is where its part is on, or
    // the one it names, and every machine when it names none of them. Machines that could not be listed are the answer
    // `unread`, with the code and the sentence of that refusal.
    async #fleet(context: Context, space: string, id: string, input: Asked): Promise<Read> {
        const whole = this.#pages.find(
            (shown) => shown.id === id && spaceOf(shown) === space && shown.whole !== undefined,
        )?.whole;
        if (whole !== undefined) {
            return await readOf(input.page, async () => await whole(context, ''));
        }
        const at = this.#pages.find(
            (shown) => shown.id === id && spaceOf(shown) === space && shown.every !== undefined,
        );
        const every = at?.every;
        const read = this.#pages.find(
            (shown) => shown.id === id && spaceOf(shown) === space && isAcross(shown),
        );
        if (at === undefined || every === undefined) {
            return read === undefined
                ? await this.#placeOf(context, space, id, input.page)
                : await this.#across(context, read, input.page);
        }
        const there = await this.#listed(context);
        if (there.refused) {
            return machinesRefused(there.error, this.#remedy);
        }
        const on = await onOf(context, at, there.names);
        const scoped = on.includes(input.scope) ? [input.scope] : on;
        const scope = on.includes(input.scope) ? input.scope : everywhere;
        return await readOf(
            input.page,
            async () => await every(context, scoped, scope, input.span),
        );
    }

    // invariant: the page of every machine of a part that wrote none lists the machines where its part is on, each
    // opening its own page of the part; machines that could not be listed are the answer `unread`.
    async #across(context: Context, shown: Shown, name: string): Promise<Read> {
        const there = await this.#listed(context);
        if (there.refused) {
            return machinesRefused(there.error, this.#remedy);
        }
        const on = await onOf(context, shown, there.names);
        return await readOf(name, async () => await Promise.resolve(across(shown, on)));
    }

    // invariant: the place of a machine is read under the name its entry opens, for a machine that is there alone; a
    // page of every machine of the same id is read first. Machines that could not be listed are the answer `unread`,
    // as for a page of every machine.
    async #placeOf(context: Context, space: string, machine: string, name: string): Promise<Read> {
        const reads = this.#place;
        if (space !== machineSpace || reads === undefined) {
            return absent();
        }
        const there = await this.#listed(context);
        if (!there.names.includes(machine)) {
            return there.refused ? machinesRefused(there.error, this.#remedy) : absent();
        }
        return await readOf(name, async () => await reads(context, machine));
    }
}
