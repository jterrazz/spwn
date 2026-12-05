import { applies } from '../../../../extension/adapter.ts';
import type { Extension } from '../../../../extension/extension.ts';
import type { Facts, Home } from '../../../../extension/machine.ts';
import { bind } from '../../../../kernel/call/call.ts';
import type { Handler, Router } from '../../../../kernel/call/call.ts';
import type { Section } from '../../../../kernel/configuration/configuration.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Document } from '../../../../kernel/page/page.ts';
import { keyed } from '../../../../kernel/record/record.ts';
import type { Shelf } from '../../../../kernel/record/record.ts';
import type { Effect } from '../../../../plugin/plugin.ts';
import type { Need } from '../../../findings/contract/findings.ts';
import { calls, hold, noMachine, scoped, section, validate } from '../../../host/host.ts';
import type { Here, Open } from '../../../host/host.ts';
import type { Page as Shown } from '../../../navigation/composition.ts';
import { extensionOf, extensionsOf } from '../../contract/extensions.ts';
import { notHere } from '../../contract/facts.ts';
import { off, on } from '../../contract/switches.ts';
import { build, shownExtension } from './build.ts';
import { resolved } from './configuration.ts';
import type { Resolved } from './configuration.ts';
import type { Sections } from './gateway/configuration.ts';
import { Known } from './facts.ts';
import type { Histories } from './gateway/histories.ts';
import { handle, noFleet } from './handle.ts';
import type { Fleet as Reached } from './handle.ts';
import { later } from './later.ts';
import type { Job, Machines } from './life.ts';
import { listed, shownOf } from './lists.ts';
import { namedOf } from './named.ts';
import { briefsOf, toldOf } from './pages.ts';
import { homedOver } from './placed.ts';
import {
    checksOf,
    endsOf,
    heldEffects,
    heldKeys,
    jobsOf,
    opensOf,
    spelledFirst,
} from './planned.ts';
import type { Check, Opened } from './planned.ts';
import { readsOf } from './reads.ts';
import type { Fleet, Given, Made, Pinned, Reach, Sized, Spaces } from './spaces.ts';
import { openSwitches, Switches } from './switches.ts';
import type { Declared } from './switches.ts';

// value: the parts the engine holds over its spaces: the calls of the switches and of every part, the parts in the
// order they are judged, the names of the machines that are there, the pages of the parts for the tree, none when no
// space is handed; the configuration resolved over their sections; and what the parts set right on This Mac as the
// engine opens.
export type Parts = {
    readonly calls: readonly Handler[];
    // value: every check a part gave, each read on a machine through the handle of who gave it, for the needs.
    readonly checks: readonly Check[];
    readonly configuration: Resolved;
    // value: what every part lets go as the engine ends, each in turn.
    readonly ends: (context: Context) => Promise<void>;
    // value: every job a part gave, named `<part>.<job>` and run through the handle of who gave it, the spaces' first.
    readonly jobs: readonly Job[];
    readonly machines: (context: Context) => Promise<readonly string[]>;
    // value: the machines as the tree lists them (`Fleet.listed`).
    readonly listed: (context: Context) => Promise<readonly string[]>;
    // value: the machines the tree names whatever the others answer (`Fleet.here`).
    readonly here: readonly string[];
    // value: one machine the space gives found, and stopped, its disk kept.
    readonly reached: Pick<Machines, 'locate' | 'stop'>;
    readonly opens: (context: Context) => Promise<void>;
    readonly pages: readonly Shown[] | undefined;
    readonly parts: readonly Extension[];
    readonly pinned: Pinned;
    readonly place: ((context: Context, machine: string) => Promise<Document>) | undefined;
    // value: the size a machine the space gives holds now, and whether it is stopped now; none and false where the
    // space says nothing of it.
    readonly sized: (context: Context, machine: string) => Promise<Sized>;
    readonly stopped: (context: Context, machine: string) => Promise<boolean>;
    readonly unled: ((context: Context) => Promise<void>) | undefined;
};

// value: what a machine follows when no space reads a file: no file.
const undeclared: Declared = async () => await Promise.resolve(['', '', false] as const);

// value: the machines a part meets: the ones the space gave, read when they are asked, so the space is composed
// after the switches it is handed the key of; a machine the space says nothing of is one Spwn did not make.
function reachedOf(fleet: () => Fleet): Reached & { readonly made: Made } {
    return {
        locate: async (context, machine) => {
            await (fleet().locate ?? noFleet.locate)(context, machine);
        },
        made: async (context, machine) =>
            await (fleet().made?.(context, machine) ?? Promise.resolve(false)),
        run: async (context, machine, command) =>
            await (fleet().run ?? noFleet.run)(context, machine, command),
    };
}

// invariant: the configuration is resolved once, from the sections every part declares, then the spaces', then the
// faces', each name declared once; a section named twice refuses the engine, so no unit is ever handed the values of
// another that shares its name.
function configured(
    parts: readonly Extension[],
    spaces: Spaces,
    faces: readonly Section[],
    file: Sections | undefined,
): Resolved {
    const sections = [
        ...parts
            .filter((part) => (part.configuration?.keys ?? []).length > 0)
            .map((part) => section(part)),
        ...(spaces.sections ?? []),
        ...faces,
    ];
    return resolved(sections, file);
}

// value: what the parts are composed with: the effects of the plugins, the extensions the program listed, the sections
// of the faces and the file, the histories and the shelf of the memory, each read once the memory is composed, the
// home of This Mac, the peers a list asks, the process the engine runs as, and the spaces.
type Holding = {
    readonly needs: (context: Context, machine: string) => Promise<readonly Need[]>;
    readonly reach: Omit<Reach, 'pages' | 'shelf'>;
    readonly effects: readonly Effect[];
    readonly extensions: readonly Extension[];
    readonly faces: readonly Section[];
    readonly file: Sections | undefined;
    readonly histories: () => Histories;
    readonly homed: (() => Promise<Home>) | undefined;
    readonly peers: Router;
    readonly process: number;
    readonly shelf: () => Shelf;
    readonly spaces: Spaces | undefined;
};

// value: what the spaces give once the parts are judged: the configuration resolved, what a machine follows, and the
// machines; each part's handle reads them as they are then.
type Settled = { configuration?: Resolved; declared: Declared; fleet: Fleet; here?: Here };

// value: how a part reaches a machine: its handle opened on a machine the space gives, holding the values of the
// section named after it, the histories, the home and the one port of root of the spaces; and that handle scoped by
// what the part declared.
function openers(
    given: Holding,
    settled: Settled,
    switches: Switches,
    known: Known,
): { readonly open: (part: Extension) => Open; readonly opened: Opened } {
    const reached = reachedOf(() => settled.fleet);
    const port = given.spaces?.root?.(reached.made);
    const handed =
        (part: Extension): Open =>
        async (context, machine) => {
            await reached.locate(context, machine);
            const facts =
                part.adapters === undefined
                    ? known.held(machine)
                    : await known.of(context, machine);
            return handle({
                facts,
                fleet: reached,
                histories: given.histories(),
                homed: given.homed,
                machine,
                of: part,
                port,
                process: given.process,
                switches,
                values: settled.configuration?.values(part.name) ?? new Map(),
            });
        };
    // invariant: a page or a call of a part named for a machine it does not apply to is refused before it runs, in
    // the engine's words (plan amendment 159); its jobs and its checks are the beat's and the needs' to skip.
    const open =
        (part: Extension): Open =>
        async (context, machine) => {
            const machined = await handed(part)(context, machine);
            if (!applies(part, machined.facts())) {
                throw notHere.of(`${part.name} on ${machine}`);
            }
            return machined;
        };
    return {
        open,
        opened: (part) => async (context, machine) =>
            scoped(part, await handed(part)(context, machine)),
    };
}

// value: what the machines say they are, each read through the door its commands take, kept in the memory.
function knownOf(given: Holding, settled: Settled): Known {
    const reached = reachedOf(() => settled.fleet);
    return new Known({
        recorded: async (context, machine) =>
            await (settled.fleet.system?.(context, machine) ?? Promise.resolve('')),
        run: reached.run,
        shelf: given.shelf,
    });
}

// value: the switches of the extensions the program listed, each turned in one row of the memory.
function switchesOf(given: Holding, held: readonly Extension[], settled: Settled): Switches {
    return new Switches({
        book: () => openSwitches(given.shelf()),
        declared: async (context, machine, key) => await settled.declared(context, machine, key),
        locate: reachedOf(() => settled.fleet).locate,
        names: held.map((one) => one.name),
        opted: held.filter((one) => one.opt === true).map((one) => one.name),
    });
}

// invariant: what the spaces give is read once the parts are judged and the configuration resolved: what a machine
// follows, the machines, composed on the shelf as it is at each use and the vault's delivery, and the name This Mac
// has, read from that shelf.
function settle(
    settled: Settled,
    given: Holding,
    keys: Given,
    held: { readonly configuration: Resolved; readonly parts: readonly Extension[] },
): void {
    settled.configuration = held.configuration;
    settled.declared = given.spaces?.declared?.(keys) ?? undeclared;
    settled.fleet =
        given.spaces?.fleet?.({
            ...given.reach,
            carries: [
                ...given.reach.carries,
                ...held.parts.flatMap((part) =>
                    (part.histories ?? []).map((history) => keyed(`${part.name}.${history.name}`)),
                ),
            ],
            pages: toldOf(held.parts),
            shelf: later(given.shelf),
        }) ?? {};
    const here = given.spaces?.here?.(later(given.shelf));
    if (here !== undefined) {
        settled.here = here;
    }
}

// value: whether a host key is pinned for a machine of this Mac when the machines say nothing of it: none is.
async function unpinned(): Promise<boolean> {
    return await Promise.resolve(false);
}

// value: the pages of the parts and the lists of the spaces for the tree, none when no space is handed.
function pagesOf(
    given: Holding,
    parts: readonly Extension[],
    open: (part: Extension) => Open,
    switches: Switches,
    known: Known,
): readonly Shown[] | undefined {
    if (given.spaces === undefined) {
        return undefined;
    }
    const told = async (context: Context, machine: string): Promise<Facts> =>
        await known.of(context, machine);
    return [
        ...parts.flatMap((part) => shownOf(part, open(part), switches, told)),
        ...listed(given.spaces.lists ?? [], given.peers),
    ];
}

// invariant: the engine holds whatever parts it is handed, none by name: the ones of the spaces and the extensions
// alike, each judged by the same rules before any call runs, and a program that cannot be composed is refused here.
// Each part reaches a machine through its handle alone, opened on a machine the space gives and scoped by what it
// declared where its calls are bound (`host.calls`); a switch is the engine's, read in one order, and turns one row of the memory.
// The configuration is resolved over the parts once they are judged, beside the sections of the faces and over the
// sections of the file; a part's handle holds the values of the section named after it and of no other.
export function composeParts(given: Holding): Parts {
    const held = hold(...given.extensions);
    const settled: Settled = { declared: undeclared, fleet: {} };
    const switches = switchesOf(given, held, settled);
    const known = knownOf(given, settled);
    const { open, opened } = openers(given, settled, switches, known);
    const keys: Given = {
        briefs: briefsOf(held, opened),
        effects: heldEffects(given.effects),
        keys: [switches.key(), ...heldKeys(held, opened)],
        made: reachedOf(() => settled.fleet).made,
        needs: given.needs,
        open: opened,
        shelf: later(given.shelf),
        ...readsOf(() => settled.fleet),
    };
    const parts = [...hold(...(given.spaces?.parts?.(keys) ?? [])), ...held];
    const wrong = validate(...parts);
    if (wrong !== undefined) {
        throw wrong;
    }
    const configuration = configured(parts, given.spaces ?? {}, given.faces, given.file);
    settle(settled, given, keys, { configuration, parts });
    return {
        calls: [
            ...(settled.fleet.calls ?? []),
            bind(on, switches.turn(true)),
            bind(off, switches.turn(false)),
            bind(extensionsOf, async () => await Promise.resolve(build(held))),
            bind(
                extensionOf,
                async (_context, input) =>
                    await Promise.resolve(shownExtension(held, input.extension)),
            ),
            ...(given.spaces?.calls?.(keys) ?? []),
            ...parts.flatMap((part) => calls(part, open(part), settled.here)),
        ],
        checks: checksOf(parts, opened),
        configuration,
        ends: endsOf(parts),
        jobs: jobsOf(parts, opened),
        ...namedOf(() => settled.fleet),
        opens: spelledFirst(settled.fleet.spell, opensOf(parts, opened)),
        pages: pagesOf(given, parts, open, switches, known),
        parts,
        pinned: settled.fleet.pinned ?? unpinned,
        place: homedOver(held, given.needs, () => settled.fleet, switches, known),
        reached: {
            locate: reachedOf(() => settled.fleet).locate,
            stop: async (context, machine) => {
                const { stop } = settled.fleet;
                if (stop === undefined) {
                    throw noMachine.of(machine);
                }
                known.stopped(machine);
                return await stop(context, machine);
            },
        },
        ...readsOf(() => settled.fleet),
        unled: settled.fleet.unled,
    };
}
