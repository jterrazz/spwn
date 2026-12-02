import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import { from } from '../../../../kernel/failure/mode.ts';
import {
    absent,
    answered,
    back,
    entry,
    everywhere,
    group,
    inbox,
    listed,
    machinePlace,
    navigation,
    note,
    place,
    quantity,
    refusal,
    soundNavigation,
    unread as unreadGroup,
    waiting,
} from '../../../../kernel/page/page.ts';
import type { Document, Navigation as Tree, Read } from '../../../../kernel/page/page.ts';
import { machines as machineSpace } from '../../../../kernel/page/navigation.ts';
import type { Entry, Group, Place } from '../../../../kernel/page/navigation.ts';
import { unlisted, unread, unsound } from '../../contract/navigation.ts';
import type { Asked, Pages } from '../../contract/navigation.ts';
import { first, fleet, fleetParsed, named, parsed } from '../domain/name.ts';

// value: a page a part of the program gave, as the tree lists it and as it is read: its id and title; the mark of its
// entry, the icon its part said; its place among the pages of its space, from 1; the space of the part that gave it,
// none for a part of the core, which is listed first; what reads it for a machine under the span picked, none for a
// page whose body is code; what reads it over every machine of a scope, none for a page read one machine at a time;
// whether its part is on for a machine, none for a part on everywhere; whether its part is an outline, an entry of the
// tree of its space that nothing reads yet; the title of the group of its space that lists it, for a page of a space
// read once for the whole space and never for a machine; and what reads that page once, none for the page of a list
// its brick does not answer yet.
export type Shown = {
    readonly every?: (
        context: Context,
        machines: readonly string[],
        scope: string,
        span: string,
    ) => Promise<Document>;
    readonly group?: string;
    readonly icon: string;
    readonly id: string;
    readonly on?: (context: Context, machine: string) => Promise<boolean>;
    readonly order: number;
    readonly outline?: boolean;
    readonly read?: (context: Context, machine: string, span: string) => Promise<Document>;
    readonly space?: string;
    readonly title: string;
    readonly whole?: (context: Context) => Promise<Document>;
};

async function isOn(shown: Shown, context: Context, machine: string): Promise<boolean> {
    return shown.on === undefined || (await shown.on(context, machine));
}

// value: whether the page is one of its space, listed in a group of its own and never under a machine.
function isSpaced(shown: Shown): boolean {
    return (shown.group ?? '') !== '';
}

// value: the space a page is listed in: its part's, or the Machine space for a part of the core.
function spaceOf(shown: Shown): string {
    return (shown.space ?? '') === '' ? machineSpace : (shown.space ?? '');
}

// value: the title of the group the pages of every machine are listed under, in the tree of each space.
const everyTitle = 'Extensions';

// value: the mark of the entry of a machine, and the words of its groups. The entry of a page says the icon of its page.
const machineMark = 'machine';
const fleetTitle = 'Machines';

// value: the groups of the tree of a machine, in their order: the pages of the core and of the Machine space under
// no title, then the ones of each other space under its own.
const grouped: readonly { readonly space: string; readonly title: string }[] = [
    { space: '', title: '' },
    { space: 'machine', title: '' },
    { space: 'agent', title: 'Agent' },
    { space: 'os', title: 'OS' },
];

const spaces = [machineSpace, 'agent', 'os'] as const;

type Space = (typeof spaces)[number];

// value: the groups of the three trees, as they are built.
type Trees = Record<Space, Group[]>;

function isSpace(space: string): space is Space {
    return spaces.some((one) => one === space);
}

function ordered(pages: readonly Shown[]): readonly Shown[] {
    return pages.toSorted((a, b) => a.order - b.order);
}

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
    return await reads().then(
        (document) => pageOf(name, document, undefined),
        (error: unknown) => pageOf(name, undefined, error),
    );
}

function machinesRefused(error: unknown): Read {
    const refused = unread.because('the machines', error);
    return refusal({ marked: refused.mode.code, why: refused.mode.when });
}

export class Navigation {
    // invariant: the pages are listed as the parts gave them; none is known here by name.
    readonly #pages: readonly Shown[];
    // value: the names of the machines that are there; none when no space gave any.
    readonly #machines: ((context: Context) => Promise<readonly string[]>) | undefined;
    // value: how many things one machine needs from its owner; none when nothing counts them.
    readonly #needs: ((context: Context, machine: string) => Promise<number>) | undefined;
    // value: what reads the page of the place of one machine, the one its entry opens; none when no space gives one.
    readonly #place: ((context: Context, machine: string) => Promise<Document>) | undefined;

    constructor(given: {
        readonly machines?: (context: Context) => Promise<readonly string[]>;
        readonly needs?: (context: Context, machine: string) => Promise<number>;
        readonly pages: readonly Shown[];
        readonly place?: (context: Context, machine: string) => Promise<Document>;
    }) {
        this.#pages = given.pages;
        this.#machines = given.machines;
        this.#needs = given.needs;
        this.#place = given.place;
    }

    // invariant: the tree is built from what the parts gave and from the machines that are there, and it never fails
    // on what could not be read: machines that were not listed are a group that says why. A machine that needs its
    // owner says how many things beside its entry, urgent, and is an entry of the inbox, which opens its place.
    async tree(context: Context): Promise<Tree> {
        const [names, error] = await this.#listed(context);
        if (error !== undefined) {
            const trees: Trees = {
                agent: [],
                machine: [
                    group({ title: fleetTitle, unread: unreadGroup({ why: from(error).mode.when }) }),
                ],
                os: [],
            };
            this.#spaced(trees);
            this.#every(trees);
            return navigation({ ...trees });
        }
        const trees: Trees = { agent: [], machine: [], os: [] };
        const entries: Entry[] = [];
        const needs: Entry[] = [];
        const places: Place[] = [];
        let waits = 0;
        for (const machine of names) {
            const count = this.#needs === undefined ? 0 : await this.#needs(context, machine);
            const opens = entry({
                label: machine,
                mark: machineMark,
                page: machinePlace(machine),
                ...(count > 0
                    ? { note: note({ amount: quantity({ unit: 'count', value: count }), urgent: true }) }
                    : {}),
            });
            if (count > 0) {
                needs.push(opens);
                waits += count;
            }
            entries.push(opens);
            places.push(
                place({
                    back: back({ label: fleetTitle, page: first }),
                    entry: opens,
                    groups: await this.#groups(context, machine),
                }),
            );
        }
        trees.machine.push(group({ entries, title: fleetTitle }));
        this.#spaced(trees);
        this.#every(trees);
        const built = navigation({
            ...trees,
            inbox: inbox({ needs }),
            places,
            waiting: waiting({ inbox: waits }),
        });
        const said = soundNavigation(built);
        if (said !== '') {
            throw unlisted.because('the tree', new Error(said));
        }
        return built;
    }

    // invariant: a page is listed when it can be read: a page of a space its brick answers, once; a page of blocks,
    // once per machine that is there and where its part is on.
    async list(context: Context): Promise<Pages> {
        const [names, error] = await this.#listed(context);
        if (error !== undefined) {
            throw unread.because('the machines', error);
        }
        const pages = this.#pages
            .filter((shown) => shown.every !== undefined || shown.whole !== undefined)
            .map((shown) => listed({ page: fleet(spaceOf(shown), shown.id), title: shown.title }));
        for (const machine of names) {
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

    // invariant: a read of a page always answers a state. A name this build did not write, and a page whose body is
    // code, are absent; a refusal of the part that was asked is the answer `unread`, with its code and its sentence;
    // only a document that is not sound fails the call.
    async page(context: Context, input: Asked): Promise<Read> {
        const [space, id, isFleet] = fleetParsed(input.page);
        if (isFleet) {
            return await this.#fleet(context, space, id, input);
        }
        const [machine, pageId, known] = parsed(input.page);
        const reads = this.#pages.find((shown) => shown.id === pageId)?.read;
        if (!known || reads === undefined) {
            return absent();
        }
        return await readOf(input.page, async () => await reads(context, machine, input.span));
    }

    async #listed(context: Context): Promise<readonly [readonly string[], unknown]> {
        if (this.#machines === undefined) {
            return [[], undefined];
        }
        return await this.#machines(context).then(
            (names): readonly [readonly string[], unknown] => [names, undefined],
            (error: unknown): readonly [readonly string[], unknown] => [[], error ?? new Error('')],
        );
    }

    // invariant: a page read over every machine, and the page of an outline, is an entry of the tree of its space,
    // once, by its order, under its own group after the machines; it opens the page of its space, never a machine's.
    #every(trees: Trees): void {
        for (const space of spaces) {
            const entries = ordered(this.#pages)
                .filter(
                    (shown) =>
                        (shown.every !== undefined || shown.outline === true) &&
                        !isSpaced(shown) &&
                        spaceOf(shown) === space,
                )
                .map((shown) => entry({ label: shown.title, mark: shown.icon, page: fleet(space, shown.id) }));
            if (entries.length > 0) {
                trees[space].push(group({ entries, title: everyTitle }));
            }
        }
    }

    // invariant: a page of a space is an entry of the tree of its space, once, under the group its brick named,
    // before the group Extensions; the groups come in the order of their first page, and the pages of a group by
    // their order. It opens the page of its space, never a machine's.
    #spaced(trees: Trees): void {
        const filled = new Map<Group[], Map<string, Entry[]>>();
        for (const shown of ordered(this.#pages)) {
            const space = spaceOf(shown);
            if (!isSpaced(shown) || !isSpace(space)) {
                continue;
            }
            const groups = trees[space];
            const titled = filled.get(groups) ?? new Map<string, Entry[]>();
            filled.set(groups, titled);
            const title = shown.group ?? '';
            let entries = titled.get(title);
            if (entries === undefined) {
                entries = [];
                titled.set(title, entries);
                groups.push(group({ entries, title }));
            }
            entries.push(entry({ label: shown.title, mark: shown.icon, page: fleet(space, shown.id) }));
        }
    }

    // invariant: the pages of one space are listed by their order, and the ones of the core before the ones of the
    // Machine space, whatever order the parts were given in. A page whose part is off on the machine is not listed there.
    async #groups(context: Context, machine: string): Promise<readonly Group[]> {
        const groups: { entries: Entry[]; title: string }[] = [];
        for (const { space, title } of grouped) {
            const entries: Entry[] = [];
            for (const shown of ordered(this.#pages)) {
                if (
                    (shown.space ?? '') === space &&
                    shown.outline !== true &&
                    !isSpaced(shown) &&
                    (await isOn(shown, context, machine))
                ) {
                    entries.push(entry({ label: shown.title, mark: shown.icon, page: named(machine, shown.id) }));
                }
            }
            const [head] = groups;
            if (entries.length === 0) {
                continue;
            }
            if (title === '' && head !== undefined) {
                head.entries.push(...entries);
            } else {
                groups.push({ entries, title });
            }
        }
        return groups.map((one) => group(one));
    }

    // invariant: a page of every machine is read over the scope asked: every machine there is where its part is on, or
    // the one it names, and every machine when it names none of them. Machines that could not be listed are the answer
    // `unread`, with the code and the sentence of that refusal.
    async #fleet(context: Context, space: string, id: string, input: Asked): Promise<Read> {
        const whole = this.#pages.find(
            (shown) => shown.id === id && spaceOf(shown) === space && shown.whole !== undefined,
        )?.whole;
        if (whole !== undefined) {
            return await readOf(input.page, async () => await whole(context));
        }
        const at = this.#pages.find(
            (shown) => shown.id === id && spaceOf(shown) === space && shown.every !== undefined,
        );
        const every = at?.every;
        if (at === undefined || every === undefined) {
            return await this.#placeOf(context, space, id, input.page);
        }
        const [names, error] = await this.#listed(context);
        if (error !== undefined) {
            return machinesRefused(error);
        }
        const on: string[] = [];
        for (const machine of names) {
            if (await isOn(at, context, machine)) {
                on.push(machine);
            }
        }
        const scoped = on.includes(input.scope) ? [input.scope] : on;
        const scope = on.includes(input.scope) ? input.scope : everywhere;
        return await readOf(input.page, async () => await every(context, scoped, scope, input.span));
    }

    // invariant: the place of a machine is read under the name its entry opens, for a machine that is there alone; a
    // page of every machine of the same id is read first. Machines that could not be listed are the answer `unread`,
    // as for a page of every machine.
    async #placeOf(context: Context, space: string, machine: string, name: string): Promise<Read> {
        const reads = this.#place;
        if (space !== machineSpace || reads === undefined) {
            return absent();
        }
        const [names, error] = await this.#listed(context);
        if (error !== undefined) {
            return machinesRefused(error);
        }
        if (!names.includes(machine)) {
            return absent();
        }
        return await readOf(name, async () => await reads(context, machine));
    }
}
