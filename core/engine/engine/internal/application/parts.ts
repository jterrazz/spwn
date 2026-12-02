import type { Extension } from '../../../../extension/extension.ts';
import type { Key } from '../../../../extension/key.ts';
import type { Home } from '../../../../extension/machine.ts';
import { bind } from '../../../../kernel/call/call.ts';
import type { Handler, Router } from '../../../../kernel/call/call.ts';
import type { Section } from '../../../../kernel/configuration/configuration.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Shelf } from '../../../../kernel/record/record.ts';
import { calls, every, hold, reads, refused, section, validate } from '../../../host/host.ts';
import type { Open } from '../../../host/host.ts';
import type { Page as Shown } from '../../../navigation/composition.ts';
import { off, on } from '../../contract/switches.ts';
import { resolved } from './configuration.ts';
import type { Resolved } from './configuration.ts';
import type { Sections } from './gateway/configuration.ts';
import type { Histories } from './gateway/histories.ts';
import { handle, noFleet } from './handle.ts';
import { listed } from './lists.ts';
import type { List } from './lists.ts';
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
    // value: the pages that list what a brick of a space keeps, each read once for its whole space.
    readonly lists?: readonly List[];
    readonly parts?: (given: Given) => readonly Extension[];
    // value: the sections of the configuration the bricks of the spaces read, each declared by its brick.
    readonly sections?: readonly Section[];
};

// value: the parts the engine holds over its spaces: the calls of the switches and of every part, the parts in the
// order they are judged, the names of the machines that are there, and the pages of the parts for the tree, none when
// no space is handed; and the configuration resolved over their sections.
export type Parts = {
    readonly calls: readonly Handler[];
    // value: every check a part gave, each read on a machine through the handle of who gave it, for the needs.
    readonly checks: readonly Check[];
    readonly configuration: Resolved;
    readonly machines: (context: Context) => Promise<readonly string[]>;
    readonly pages: readonly Shown[] | undefined;
    readonly parts: readonly Extension[];
};

// value: a check a part gave, as the needs read it on a machine by its name.
export type Check = {
    readonly name: string;
    readonly read: (
        context: Context,
        machine: string,
    ) => Promise<readonly { readonly repair: string; readonly says: string }[]>;
};

// value: the checks of every part, each read through the handle the part is opened with on the machine named.
function checksOf(parts: readonly Extension[], open: (part: Extension) => Open): readonly Check[] {
    return parts.flatMap((part) =>
        (part.checks ?? []).map(
            (check): Check => ({
                name: check.name,
                read: async (context, machine) =>
                    await check.read(context, await open(part)(context, machine)),
            }),
        ),
    );
}

// value: a history a part declares, as the memory keeps it: the name of its store and the one line it says.
export type Kept = { readonly name: string; readonly says: string };

// invariant: the histories every part declares, each kept in a store named `<part>.<history>`; a name the memory
// already keeps refuses the engine.
export function historiesOf(parts: readonly Extension[], taken: readonly string[]): readonly Kept[] {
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

// value: the shelf of the memory as a space is handed it, before the memory is composed: the engine composes the
// memory from what every part declares, so each use reads the shelf as it is then.
function later(shelf: () => Shelf): Shelf {
    return {
        all: async (context) => await shelf().all(context),
        amend: async (context, name, key, change) => {
            await shelf().amend(context, name, key, change);
        },
        delete: async (context, name, key) => {
            await shelf().delete(context, name, key);
        },
        empty: async (context, ...names) => {
            await shelf().empty(context, ...names);
        },
        get: async (context, name, key) => await shelf().get(context, name, key),
        list: async (context, name) => await shelf().list(context, name),
        put: async (context, name, key, document) => {
            await shelf().put(context, name, key, document);
        },
        rekey: async (context, moves) => {
            await shelf().rekey(context, moves);
        },
    };
}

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
    readonly histories: () => Histories;
    readonly homed: (() => Promise<Home>) | undefined;
    readonly peers: Router;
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
                histories: given.histories(),
                homed: given.homed,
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
    fleet = given.spaces?.fleet?.({ shelf: later(given.shelf) }) ?? {};
    return {
        calls: [
            bind(on, switches.turn(true)),
            bind(off, switches.turn(false)),
            ...parts.flatMap((part) => calls(part, open(part), undefined)),
        ],
        checks: checksOf(parts, open),
        configuration,
        machines: async (context) => await (fleet.names?.(context) ?? Promise.resolve([])),
        pages:
            given.spaces === undefined
                ? undefined
                : [
                      ...parts.flatMap((part) => shownOf(part, open(part), switches)),
                      ...listed(given.spaces.lists ?? [], given.peers),
                  ],
        parts,
    };
}
