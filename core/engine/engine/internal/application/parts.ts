import type { Extension } from '../../../../extension/extension.ts';
import type { Key } from '../../../../extension/key.ts';
import type { Home } from '../../../../extension/machine.ts';
import { bind } from '../../../../kernel/call/call.ts';
import type { Handler, Router } from '../../../../kernel/call/call.ts';
import type { Section } from '../../../../kernel/configuration/configuration.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Shelf } from '../../../../kernel/record/record.ts';
import type { Value } from '../../../../kernel/secret/value.ts';
import type { Effect } from '../../../../plugin/plugin.ts';
import { calls, hold, refused, scoped, section, validate } from '../../../host/host.ts';
import type { Here, Open } from '../../../host/host.ts';
import type { Page as Shown } from '../../../navigation/composition.ts';
import { off, on } from '../../contract/switches.ts';
import { resolved } from './configuration.ts';
import type { Resolved } from './configuration.ts';
import type { Sections } from './gateway/configuration.ts';
import type { Histories } from './gateway/histories.ts';
import { handle, noFleet } from './handle.ts';
import type { Port, Fleet as Reached } from './handle.ts';
import { later } from './later.ts';
import { listed, shownOf } from './lists.ts';
import type { List } from './lists.ts';
import { heldEffects, heldKeys, opensOf } from './planned.ts';
import type { Opened } from './planned.ts';
import { openSwitches, Switches } from './switches.ts';
import type { Declared } from './switches.ts';

// value: whether Spwn made the machine of that name, as the record the engine of this Mac keeps of it says.
export type Made = (context: Context, machine: string) => Promise<boolean>;

// value: the machines, as a space gives them to the engine: the names of the ones that are there, whether one is
// there, a command run on one, and whether Spwn made one. An error it answers is already one a person can read; what
// it does not give, no machine answers, and no machine is one Spwn made.
export type Fleet = Partial<Reached> & {
    readonly made?: Made;
    readonly names?: (context: Context) => Promise<readonly string[]>;
    // value: whether a host key, its line `ssh-ed25519` then its key, is pinned for a machine of this Mac, which the
    // agent of the owner's ssh asks before it keeps a binding; none says no host key is.
    readonly pinned?: Pinned;
    // value: Spwn's block taken back from the owner's ssh configuration as Spwn is uninstalled; none writes nothing.
    readonly unled?: (context: Context) => Promise<void>;
};

// value: what every part gave, collected once, for the bricks of a space that own each concept: the keys of a file,
// the switches' own first, each planned through the handle of who gave it and held to steps that run as the user; the
// effects of the plugins, held to the same; and whether Spwn made a machine, as the fleet says it.
export type Given = {
    readonly effects: readonly Effect[];
    readonly keys: readonly Key[];
    readonly made: Made;
};

// value: whether a host key is pinned for a machine of this Mac.
export type Pinned = (context: Context, hostKey: string) => Promise<boolean>;

// value: the delivery of a secret of the vault to a machine of this Mac it is granted to, which the start of a
// machine asks; the vault refuses it when the link asks it.
export type Deliver = (context: Context, machine: string, name: string) => Promise<Value>;

// value: what the machines of a space are composed on: the shelf of the memory, which refuses every read and write
// until the engine opened it, and the vault's delivery of a secret to a machine.
export type Reach = { readonly deliver: Deliver; readonly shelf: Shelf };

// value: what stands on the engine, as the one file that names the bricks of the spaces hands it: the parts they give
// through the API, built from what every part gave, the machines, what the file a machine follows declares, and the
// one port of root of a machine, given what tells whether Spwn made it.
// invariant: the engine names no brick of a space. With nothing handed, it composes whole: no part of a space, no
// machine, no machine that follows a file, and every plan of admin steps refused before anything runs.
export type Spaces = {
    readonly declared?: (given: Given) => Declared;
    readonly fleet?: (reach: Reach) => Fleet;
    // value: the name This Mac has, read from the shelf of the memory, which a call confirmed on This Mac is matched
    // against; with none, This Mac is named This Mac.
    readonly here?: (shelf: Shelf) => Here;
    // value: the pages that list what a brick of a space keeps, each read once for its whole space.
    readonly lists?: readonly List[];
    readonly parts?: (given: Given) => readonly Extension[];
    readonly root?: (made: Made) => Port | undefined;
    // value: the sections of the configuration the bricks of the spaces read, each declared by its brick.
    readonly sections?: readonly Section[];
};

// value: the parts the engine holds over its spaces: the calls of the switches and of every part, the parts in the
// order they are judged, the names of the machines that are there, the pages of the parts for the tree, none when no
// space is handed; the configuration resolved over their sections; and what the parts set right on This Mac as the
// engine opens.
export type Parts = {
    readonly calls: readonly Handler[];
    // value: every check a part gave, each read on a machine through the handle of who gave it, for the needs.
    readonly checks: readonly Check[];
    readonly configuration: Resolved;
    readonly machines: (context: Context) => Promise<readonly string[]>;
    readonly opens: (context: Context) => Promise<void>;
    readonly pages: readonly Shown[] | undefined;
    readonly parts: readonly Extension[];
    readonly pinned: Pinned;
    readonly unled: ((context: Context) => Promise<void>) | undefined;
};

// value: a check a part gave, as the needs read it on a machine by its name.
export type Check = {
    readonly name: string;
    readonly read: (
        context: Context,
        machine: string,
    ) => Promise<readonly { readonly repair: string; readonly says: string }[]>;
};

// invariant: the checks of every part, each read through the handle the part is opened with on the machine named,
// scoped by what the part declared: a check reaches no more than its part's grants.
function checksOf(parts: readonly Extension[], open: Opened): readonly Check[] {
    return parts.flatMap((part) =>
        (part.checks ?? []).map((check): Check => ({
            name: check.name,
            read: async (context, machine) =>
                await check.read(context, await open(part)(context, machine)),
        })),
    );
}

// value: a history a part declares, as the memory keeps it: the name of its store and the one line it says.
export type Kept = { readonly name: string; readonly says: string };

// invariant: the histories every part declares, each kept in a store named `<part>.<history>`; a name the memory
// already keeps refuses the engine.
export function historiesOf(
    parts: readonly Extension[],
    taken: readonly string[],
): readonly Kept[] {
    const kept: Kept[] = [];
    for (const part of parts) {
        for (const history of part.histories ?? []) {
            const name = `${part.name}.${history.name}`;
            if ([...taken, ...kept.map((one) => one.name)].includes(name)) {
                throw refused.of(
                    `the history ${history.name} of ${part.name}: the memory already keeps a store ${name}`,
                );
            }
            kept.push({ name, says: history.description });
        }
    }
    return kept;
}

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
    readonly deliver: Deliver;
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
): { readonly open: (part: Extension) => Open; readonly opened: Opened } {
    const reached = reachedOf(() => settled.fleet);
    const port = given.spaces?.root?.(reached.made);
    const open =
        (part: Extension): Open =>
        async (context, machine) => {
            await reached.locate(context, machine);
            return handle({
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
    return {
        open,
        opened: (part) => async (context, machine) =>
            scoped(part, await open(part)(context, machine)),
    };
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
function settle(settled: Settled, given: Holding, keys: Given, configuration: Resolved): void {
    settled.configuration = configuration;
    settled.declared = given.spaces?.declared?.(keys) ?? undeclared;
    settled.fleet =
        given.spaces?.fleet?.({ deliver: given.deliver, shelf: later(given.shelf) }) ?? {};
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
): readonly Shown[] | undefined {
    if (given.spaces === undefined) {
        return undefined;
    }
    return [
        ...parts.flatMap((part) => shownOf(part, open(part), switches)),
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
    const { open, opened } = openers(given, settled, switches);
    const keys: Given = {
        effects: heldEffects(given.effects),
        keys: [switches.key(), ...heldKeys(held, opened)],
        made: reachedOf(() => settled.fleet).made,
    };
    const parts = [...hold(...(given.spaces?.parts?.(keys) ?? [])), ...held];
    const wrong = validate(...parts);
    if (wrong !== undefined) {
        throw wrong;
    }
    const configuration = configured(parts, given.spaces ?? {}, given.faces, given.file);
    settle(settled, given, keys, configuration);
    return {
        calls: [
            bind(on, switches.turn(true)),
            bind(off, switches.turn(false)),
            ...parts.flatMap((part) => calls(part, open(part), settled.here)),
        ],
        checks: checksOf(parts, opened),
        configuration,
        machines: async (context) => await (settled.fleet.names?.(context) ?? Promise.resolve([])),
        opens: opensOf(parts, opened),
        pages: pagesOf(given, parts, open, switches),
        parts,
        pinned: settled.fleet.pinned ?? unpinned,
        unled: settled.fleet.unled,
    };
}
