import type { Extension } from '../../../../extension/extension.ts';
import type { Key } from '../../../../extension/key.ts';
import { bind } from '../../../../kernel/call/call.ts';
import type { Handler } from '../../../../kernel/call/call.ts';
import type { Section } from '../../../../kernel/configuration/configuration.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Shelf } from '../../../../kernel/record/record.ts';
import { calls, every, hold, reads, section, validate } from '../../../host/host.ts';
import type { Open } from '../../../host/host.ts';
import type { Page as Shown } from '../../../navigation/composition.ts';
import { off, on } from '../../contract/switches.ts';
import { resolved } from './configuration.ts';
import type { Resolved } from './configuration.ts';
import type { Sections } from './gateway/configuration.ts';
import { handle, noFleet } from './handle.ts';
import type { Fleet as Reached } from './handle.ts';
import { openSwitches, Switches } from './switches.ts';
import type { Declared } from './switches.ts';

// value: the machines, as a space gives them to the engine: the names of the ones that are there, whether one is
// there, and a command run on one. An error it answers is already one a person can read; what it does not give, no
// machine answers.
export type Fleet = Partial<Reached> & {
    readonly names?: (context: Context) => Promise<readonly string[]>;
};

// value: what every part gave, collected once, for the bricks of a space that own each concept: the keys of a file,
// the switches' own first.
export type Given = { readonly keys: readonly Key[] };

// value: what the machines of a space are composed on: the shelf of the memory, which refuses every read and write
// until the engine opened it.
export type Reach = { readonly shelf: Shelf };

// value: what stands on the engine, as the one file that names the bricks of the spaces hands it: the parts they give
// through the API, built from what every part gave, the machines, and what the file a machine follows declares.
// invariant: the engine names no brick of a space. With nothing handed, it composes whole: no part of a space, no
// machine, no machine that follows a file.
export type Spaces = {
    readonly declared?: (given: Given) => Declared;
    readonly fleet?: (reach: Reach) => Fleet;
    readonly parts?: (given: Given) => readonly Extension[];
    // value: the sections of the configuration the bricks of the spaces read, each declared by its brick.
    readonly sections?: readonly Section[];
};

// value: the parts the engine holds over its spaces: the calls of the switches and of every part, the parts in the
// order they are judged, the names of the machines that are there, and the pages of the parts for the tree, none when
// no space is handed; and the configuration resolved over their sections.
export type Parts = {
    readonly calls: readonly Handler[];
    readonly configuration: Resolved;
    readonly machines: (context: Context) => Promise<readonly string[]>;
    readonly pages: readonly Shown[] | undefined;
    readonly parts: readonly Extension[];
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
// after the switches it is handed the key of.
function reachedOf(fleet: () => Fleet): Reached {
    return {
        locate: async (context, machine) => {
            await (fleet().locate ?? noFleet.locate)(context, machine);
        },
        run: async (context, machine, command) =>
            await (fleet().run ?? noFleet.run)(context, machine, command),
    };
}

// invariant: the configuration is resolved once, from the sections every part declares, then the spaces', then the
// faces', each name declared once; a section named twice refuses the engine, so no unit is ever handed the values of
// another that shares its name.
function configured(
    parts: readonly Extension[],
    spaces: Spaces | undefined,
    faces: readonly Section[],
    file: Sections | undefined,
): Resolved {
    const sections = [
        ...parts
            .filter((part) => (part.configuration?.keys ?? []).length > 0)
            .map((part) => section(part)),
        ...(spaces?.sections ?? []),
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
    readonly extensions: readonly Extension[];
    readonly faces: readonly Section[];
    readonly file: Sections | undefined;
    readonly process: number;
    readonly shelf: () => Shelf;
    readonly spaces: Spaces | undefined;
}): Parts {
    const held = hold(...given.extensions);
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
    const open =
        (part: Extension): Open =>
        async (context, machine) => {
            await reached.locate(context, machine);
            return handle({
                fleet: reached,
                machine,
                of: part,
                process: given.process,
                switches,
                values: settled.configuration?.values(part.name) ?? new Map(),
            });
        };
    const keys: Given = { keys: [switches.key()] };
    const parts = [...hold(...(given.spaces?.parts?.(keys) ?? [])), ...held];
    const wrong = validate(...parts);
    if (wrong !== undefined) {
        throw wrong;
    }
    const configuration = configured(parts, given.spaces, given.faces, given.file);
    settled.configuration = configuration;
    declared = given.spaces?.declared?.(keys) ?? undeclared;
    fleet = given.spaces?.fleet?.({ shelf: given.shelf() }) ?? {};
    return {
        calls: [
            bind(on, switches.turn(true)),
            bind(off, switches.turn(false)),
            ...parts.flatMap((part) => calls(part, open(part), undefined)),
        ],
        configuration,
        machines: async (context) => await (fleet.names?.(context) ?? Promise.resolve([])),
        pages:
            given.spaces === undefined
                ? undefined
                : parts.flatMap((part) => shownOf(part, open(part), switches)),
        parts,
    };
}
