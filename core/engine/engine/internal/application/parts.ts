import type { Extension } from '../../../../extension/extension.ts';
import type { Key } from '../../../../extension/key.ts';
import { bind } from '../../../../kernel/call/call.ts';
import type { Handler } from '../../../../kernel/call/call.ts';
import type { Section, Values } from '../../../../kernel/configuration/configuration.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Shelf } from '../../../../kernel/record/record.ts';
import type { Effect } from '../../../../plugin/plugin.ts';
import { calls, every, hold, reads, scoped, section, validate } from '../../../host/host.ts';
import type { Open } from '../../../host/host.ts';
import type { Page as Shown } from '../../../navigation/composition.ts';
import { off, on } from '../../contract/switches.ts';
import { resolved } from './configuration.ts';
import type { Resolved } from './configuration.ts';
import type { Sections } from './gateway/configuration.ts';
import { handle, noFleet } from './handle.ts';
import type { Port, Fleet as Reached } from './handle.ts';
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

// value: what the machines of a space are composed on: the shelf of the memory, which refuses every read and write
// until the engine opened it.
export type Reach = { readonly shelf: Shelf };

// value: what stands on the engine, as the one file that names the bricks of the spaces hands it: the parts they give
// through the API, built from what every part gave, the machines, what the file a machine follows declares, and the
// one port of root of a machine, given what tells whether Spwn made it.
// invariant: the engine names no brick of a space. With nothing handed, it composes whole: no part of a space, no
// machine, no machine that follows a file, and every plan of admin steps refused before anything runs.
export type Spaces = {
    readonly declared?: (given: Given) => Declared;
    readonly fleet?: (reach: Reach) => Fleet;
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
    readonly configuration: Resolved;
    readonly machines: (context: Context) => Promise<readonly string[]>;
    readonly opens: (context: Context) => Promise<void>;
    readonly pages: readonly Shown[] | undefined;
    readonly parts: readonly Extension[];
    readonly unled: ((context: Context) => Promise<void>) | undefined;
};

// invariant: a page is listed on a machine where its part is on; a part of a space, which no switch turns, is on
// everywhere; a switch that cannot be read lists the page, since the tree never fails on what could not be read.
function switched(
    switches: Switches,
    part: Extension,
): { readonly on?: (context: Context, machine: string) => Promise<boolean> } {
    if (!switches.holds(part.name)) {
        return {};
    }
    const turned = async (context: Context, machine: string): Promise<boolean> => {
        try {
            return await switches.turnedOn(context, machine, part.name);
        } catch {
            return true;
        }
    };
    return { on: turned };
}

function spaced(part: Extension): { readonly space?: string } {
    return part.space === undefined ? {} : { space: part.space };
}

// value: the pages of one part, each read through the handle of who gave it and listed where its part is on, and the
// pages of its outline, listed and read by nothing.
function shownOf(part: Extension, open: Open, switches: Switches): readonly Shown[] {
    const given = (part.pages ?? []).map((page): Shown => {
        const read = reads(part, page, open);
        const across = every(part, page, open);
        return {
            icon: page.icon,
            id: page.id,
            order: page.order,
            title: page.title,
            ...switched(switches, part),
            ...spaced(part),
            ...(read === undefined ? {} : { read }),
            ...(across === undefined ? {} : { every: across }),
        };
    });
    const outlined = (part.outline?.pages ?? []).map((page): Shown => ({
        icon: page.icon,
        id: page.id,
        order: page.order,
        outline: true,
        title: page.title,
        ...spaced(part),
    }));
    return [...given, ...outlined];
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

// value: how a part reaches a machine: its handle opened on a machine the space gives, with the values of its section
// and the one port of root of the spaces, and that handle scoped by what the part declared.
function openers(given: {
    readonly port: Port | undefined;
    readonly process: number;
    readonly reached: Reached;
    readonly switches: Switches;
    readonly values: (part: Extension) => Values;
}): { readonly open: (part: Extension) => Open; readonly opened: Opened } {
    const open =
        (part: Extension): Open =>
        async (context, machine) => {
            await given.reached.locate(context, machine);
            return handle({
                fleet: given.reached,
                machine,
                of: part,
                port: given.port,
                process: given.process,
                switches: given.switches,
                values: given.values(part),
            });
        };
    return {
        open,
        opened: (part) => async (context, machine) =>
            scoped(part, await open(part)(context, machine)),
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

// invariant: the engine holds whatever parts it is handed, none by name: the ones of the spaces and the extensions
// alike, each judged by the same rules before any call runs, and a program that cannot be composed is refused here.
// Each part reaches a machine through its handle alone, opened on a machine the space gives and scoped by what it
// declared where its calls are bound (`host.calls`); a switch is the engine's, read in one order, and turns one row of the memory.
// The configuration is resolved over the parts once they are judged, beside the sections of the faces and over the
// sections of the file; a part's handle holds the values of the section named after it and of no other.
export function composeParts(given: {
    readonly effects: readonly Effect[];
    readonly extensions: readonly Extension[];
    readonly faces: readonly Section[];
    readonly file: Sections | undefined;
    readonly process: number;
    readonly shelf: () => Shelf;
    readonly spaces: Spaces | undefined;
}): Parts {
    const held = hold(...given.extensions);
    const spaces: Spaces = given.spaces ?? {};
    let fleet: Fleet = {};
    let declared = undeclared;
    const settled: { configuration?: Resolved } = {};
    const reached = reachedOf(() => fleet);
    const switches = new Switches({
        book: () => openSwitches(given.shelf()),
        declared: async (context, machine, key) => await declared(context, machine, key),
        locate: reached.locate,
        names: held.map((one) => one.name),
        opted: held.filter((one) => one.opt === true).map((one) => one.name),
    });
    const { open, opened } = openers({
        port: spaces.root?.(reached.made),
        process: given.process,
        reached,
        switches,
        values: (part) => settled.configuration?.values(part.name) ?? new Map(),
    });
    const keys: Given = {
        effects: heldEffects(given.effects),
        keys: [switches.key(), ...heldKeys(held, opened)],
        made: reached.made,
    };
    const parts = [...hold(...(spaces.parts?.(keys) ?? [])), ...held];
    const wrong = validate(...parts);
    if (wrong !== undefined) {
        throw wrong;
    }
    const configuration = configured(parts, spaces, given.faces, given.file);
    settled.configuration = configuration;
    declared = spaces.declared?.(keys) ?? undeclared;
    fleet = spaces.fleet?.({ shelf: given.shelf() }) ?? {};
    return {
        calls: [
            bind(on, switches.turn(true)),
            bind(off, switches.turn(false)),
            ...parts.flatMap((part) => calls(part, open(part), undefined)),
        ],
        configuration,
        machines: async (context) => await (fleet.names?.(context) ?? Promise.resolve([])),
        opens: opensOf(parts, opened),
        pages:
            given.spaces === undefined
                ? undefined
                : parts.flatMap((part) => shownOf(part, open(part), switches)),
        parts,
        unled: fleet.unled,
    };
}
