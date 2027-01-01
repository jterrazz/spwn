import type { Extension } from '../../../../extension/extension.ts';
import type { Handler, Router } from '../../../../kernel/call/call.ts';
import type { Section } from '../../../../kernel/configuration/configuration.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Document } from '../../../../kernel/page/page.ts';
import type { Effect } from '../../../../plugin/plugin.ts';
import type { Check } from '../../../findings/composition.ts';
import type { Need } from '../../../findings/contract/findings.ts';
import { calls, composes, hold, noMachine, scoped, section } from '../../../host/host.ts';
import type { Open } from '../../../host/host.ts';
import type { Page as Shown } from '../../../navigation/composition.ts';
import { gateOf } from './active.ts';
import type { Told } from './active.ts';
import { resolved } from './configuration.ts';
import type { Resolved } from './configuration.ts';
import { linesCheck } from './entries.ts';
import type { Known } from './facts.ts';
import type { Sections } from './gateway/configuration.ts';
import { guestsOf } from './handed.ts';
import { jobsOf } from './jobs.ts';
import { keepingOf } from './keeping.ts';
import { later } from './later.ts';
import type { Job, Machines } from './life.ts';
import { listed, shownOf } from './lists.ts';
import type { Looking } from './looked.ts';
import type { Given, Machinery, Pinned, Reach, Settle, Sized } from './machinery.ts';
import { fansOf, identifiedBy, namedOf } from './named.ts';
import { openers, reachedOf } from './opened.ts';
import type { Opening, Settled } from './opened.ts';
import { briefsOf, toldOf } from './pages.ts';
import { homedOver } from './placed.ts';
import { checksOf, endsOf, heldEffects, heldKeys, opensOf, spelledFirst } from './planned.ts';
import { readsOf } from './reads.ts';
import { openSwitches } from './rows.ts';
import { shownCalls } from './state.ts';
import { pagesCarried } from './stores.ts';
import { Switches } from './switches.ts';
import type { Declared } from './switches.ts';
import { turningOf } from './turns.ts';

// value: the parts the engine holds over its machinery: the calls of the switches and of every part, the parts in the
// order they are judged, the machines that are there, the pages for the tree, none when no machinery is handed; the
// configuration resolved over their sections; and what the parts set right on This Mac as the engine opens.
export type Parts = Pick<Settled['fleet'], 'doors' | 'folders'> &
    ReturnType<typeof namedOf> & {
        readonly calls: readonly Handler[];
        readonly guests: ReturnType<typeof guestsOf>;
        readonly looking?: Looking | undefined;
        readonly wake?: (() => void) | undefined;
        // value: the creation of the machine a word names (`Fleet.creation`).
        readonly creation: (context: Context, machine: string) => Promise<string>;
        // value: every check a part gave, each read on a machine through the handle of who gave it, for the needs.
        readonly checks: readonly Check[];
        readonly configuration: Resolved;
        // value: the parts the machinery gave, which no owner turns.
        readonly core: readonly Extension[];
        // value: what every part lets go as the engine ends, each in turn.
        readonly ends: (context: Context) => Promise<void>;
        // value: every job a part gave, named `<part>.<job>` and run through the handle of who gave it, the core's first.
        readonly jobs: readonly Job[];
        readonly keeping: ReturnType<typeof keepingOf>;
        readonly moving: (machine: string) => boolean;
        // value: one machine the machinery gives found, and stopped, its disk kept.
        readonly reached: Pick<Machines, 'broken' | 'left' | 'locate' | 'preparing' | 'stop'>;
        // value: the id of the machine a word names, by one read of the fleet.
        readonly identified: (context: Context, word: string) => Promise<string>;
        readonly opens: (context: Context) => Promise<void>;
        readonly pages: readonly Shown[] | undefined;
        // value: what an engine that died left, settled by the beat (`Fleet.settle`).
        readonly settle?: Settle | undefined;
        readonly parts: readonly Extension[];
        readonly pinned: Pinned;
        readonly place: ((context: Context, machine: string) => Promise<Document>) | undefined;
        // value: the size a machine of the machinery holds now, and whether it is stopped; none and false where it says none.
        readonly sized: (context: Context, machine: string) => Promise<Sized>;
        readonly stopped: (context: Context, machine: string) => Promise<boolean>;
        // value: the title a face shows a machine by, none for a machine shown by its name (`readsOf`).
        readonly titled: (context: Context, machine: string) => Promise<string | undefined>;
        // value: the name this Mac's first run kept (`readsOf`), '' while none is.
        readonly called: (context: Context) => Promise<string>;
        readonly unled: ((context: Context) => Promise<void>) | undefined;
    };

// value: what a machine follows when no machinery reads a file: no file.
const undeclared: Declared = async () => await Promise.resolve(['', '', false] as const);

// invariant: the configuration is resolved once, from the sections every part declares, then the machinery's, then the
// faces', each name declared once; a section named twice refuses the engine, so no unit is ever handed the values of
// another that shares its name.
function configured(
    parts: readonly Extension[],
    machinery: Machinery,
    faces: readonly Section[],
    file: Sections | undefined,
): Resolved {
    const sections = [
        ...parts
            .filter((part) => (part.configuration?.keys ?? []).length > 0)
            .map((part) => section(part)),
        ...(machinery.sections ?? []),
        ...faces,
    ];
    return resolved(sections, file);
}

// value: what the parts are composed with: what a part's handle is opened with (`Opening`), the effects of the
// plugins, the extensions the program listed, the sections of the faces and the file, and the peers a list asks.
type Holding = Opening & {
    readonly needs: (context: Context, machine: string) => Promise<readonly Need[]>;
    readonly reach: Omit<Reach, 'pages' | 'shelf'>;
    readonly effects: readonly Effect[];
    readonly extensions: readonly Extension[];
    readonly faces: readonly Section[];
    readonly file: Sections | undefined;
    readonly peers: Router;
    readonly releasing: readonly string[];
};

// value: the switches of the extensions the program listed, each turned in one row of the memory.
function switchesOf(given: Holding, held: readonly Extension[], settled: Settled): Switches {
    return new Switches({
        book: () => openSwitches(given.shelf()),
        creation: reachedOf(() => settled.fleet).creation,
        declared: async (context, machine, key) => await settled.declared(context, machine, key),
        leaves: held.filter((one) => one.leaves !== undefined).map((one) => one.name),
        locate: reachedOf(() => settled.fleet).locate,
        names: held.map((one) => one.name),
        opted: held.filter((one) => one.opt === true).map((one) => one.name),
    });
}

// invariant: what the machinery gives is read once the parts are judged and the configuration resolved: what a machine
// follows, the machines, composed on the shelf as it is at each use, and the name This Mac
// has, read from that shelf.
function settle(
    settled: Settled,
    given: Holding,
    keys: Given,
    held: { readonly configuration: Resolved; readonly parts: readonly Extension[] },
): void {
    settled.configuration = held.configuration;
    settled.declared = given.machinery?.declared?.(keys) ?? undeclared;
    settled.fleet =
        given.machinery?.fleet?.({
            ...given.reach,
            carries: [
                ...given.reach.carries,
                ...held.parts.flatMap((part) =>
                    (part.histories ?? []).map((history) =>
                        pagesCarried(`${part.name}.${history.name}`),
                    ),
                ),
            ],
            pages: toldOf(held.parts),
            shelf: later(given.shelf),
        }) ?? {};
    const here = given.machinery?.here?.(later(given.shelf));
    if (here !== undefined) {
        settled.here = here;
    }
}

// value: whether a host key is pinned for a machine of this Mac when the machines say nothing of it: none is.
async function unpinned(): Promise<boolean> {
    return await Promise.resolve(false);
}

// value: the pages of the parts and the lists of the machinery for the tree, none when no machinery is handed.
function pagesOf(
    given: Holding,
    parts: readonly Extension[],
    open: (part: Extension) => Open,
    turned: { readonly known: Known; readonly switches: Switches },
): readonly Shown[] | undefined {
    if (given.machinery === undefined) {
        return undefined;
    }
    const told: Told = async (context, machine) => await turned.known.of(context, machine);
    return [
        ...parts.flatMap((part) => shownOf(part, open(part), turned.switches, told)),
        ...listed(given.machinery.lists ?? [], given.peers),
    ];
}

// invariant: the engine holds whatever parts it is handed, none by name: the core's own and the extensions
// alike, each judged by the same rules before any call runs, and a program that cannot be composed is refused here.
// Each part reaches a machine through its handle alone, opened on a machine the machinery gives and scoped by what it
// declared where its calls are bound (`host.calls`); a switch is the engine's, read in one order, and turns one row of the memory.
// The configuration is resolved over the parts once they are judged, beside the sections of the faces and over the
// sections of the file; a part's handle holds the values of the section named after it and of no other.
export function composeParts(given: Holding): Parts {
    const held = hold(...given.extensions);
    const settled: Settled = { declared: undeclared, fleet: {} };
    const switches = switchesOf(given, held, settled);
    const { known, open, opened } = openers(given, settled, switches);
    const keys: Given = {
        ...targets(open, settled, given.reach),
        briefs: briefsOf(held, opened, switches),
        effects: heldEffects(given.effects),
        keys: [switches.key(), ...heldKeys(held, opened)],
        needs: given.needs,
        open: opened,
        shelf: later(given.shelf),
        ...readsOf(() => settled, known),
    };
    const core = hold(...(given.machinery?.parts?.(keys) ?? []));
    const parts = judged(core, held);
    const configuration = configured(parts, given.machinery ?? {}, given.faces, given.file);
    settle(settled, given, keys, { configuration, parts });
    const fans = fansOf(() => settled.fleet);
    const gate = gateOf(known, switches);
    const { looking } = settled.fleet;
    return {
        calls: [
            ...(settled.fleet.calls ?? []),
            ...turningOf(given.peers, settled, { gate, opened, parts, switches }),
            ...shownCalls(held, {
                gate,
                locate: reachedOf(() => settled.fleet).locate,
                stopped: keys.stopped,
                switches,
            }),
            ...(given.machinery?.calls?.(keys) ?? []),
            ...parts.flatMap((part) => calls(part, open(part), settled.here, fans)),
        ],
        checks: [
            ...checksOf(parts, opened, gate),
            linesCheck(async (context, machine) => await switches.declared(context, machine)),
        ],
        configuration,
        core,
        creation: keys.creation,
        ends: endsOf(parts),
        jobs: jobsOf(parts, opened, gate, { looking, releasing: given.releasing }),
        keeping: keepingOf(held, switches, () => settled.fleet.upholding),
        moving: (machine) => settled.fleet.moving?.(machine) === true,
        ...namedOf(() => settled.fleet),
        opens: spelledFirst(settled.fleet.spell, opensOf(parts, opened)),
        pages: pagesOf(given, parts, open, { known, switches }),
        parts,
        pinned: settled.fleet.pinned ?? unpinned,
        place: homedOver(held, given.needs, () => settled.fleet, { known, switches }),
        reached: lifecycle(() => settled.fleet),
        identified: identifiedBy(() => settled.fleet),
        ...readsOf(() => settled, known),
        ...ledOf(settled.fleet),
    };
}

// value: the parts as they are handed, the core's first, once none of them is wrong.
function judged(
    core: readonly Extension[],
    extensions: readonly Extension[],
): readonly Extension[] {
    const wrong = composes(core, extensions);
    if (wrong !== undefined) {
        throw wrong;
    }
    return [...core, ...extensions];
}

function ledOf(
    fleet: Settled['fleet'],
): Pick<Parts, 'doors' | 'folders' | 'guests' | 'looking' | 'settle' | 'unled' | 'wake'> {
    const { doors, folders, looking, settle: act, unled, wake } = fleet;
    return { doors, folders, guests: guestsOf(fleet), looking, settle: act, unled, wake };
}

function targets(
    open: (part: Extension) => Open,
    settled: Settled,
    { aged, mark, now }: Pick<Reach, 'aged' | 'mark' | 'now'>,
): Pick<Given, 'aged' | 'creation' | 'listed' | 'made' | 'mark' | 'now' | 'publicOpen'> {
    return {
        aged,
        mark,
        now,
        made: reachedOf(() => settled.fleet).made,
        publicOpen: (part) => async (context, name) =>
            scoped(part, await open(part)(context, name)),
        listed: namedOf(() => settled.fleet).listed,
        creation: reachedOf(() => settled.fleet).creation,
    };
}

function lifecycle(fleet: () => Settled['fleet']): Parts['reached'] {
    return {
        broken: async (context, refused) => await fleet().broken?.(context, refused),
        preparing: async (context) => await fleet().preparing?.(context),
        left: async (context) => (await fleet().left?.(context)) ?? [],
        locate: reachedOf(fleet).locate,
        stop: async (context, machine) => {
            const { stop } = fleet();
            if (stop === undefined) {
                throw noMachine.of(machine);
            }
            return await stop(context, machine);
        },
    };
}
