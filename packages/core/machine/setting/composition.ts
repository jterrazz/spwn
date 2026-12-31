import type { Files } from '../../engine/system/contract/files.ts';
import { defineCall } from '../../extension/bind.ts';
import type { Extension } from '../../extension/extension.ts';
import { runOnMachine } from '../../extension/extension.ts';
import { defineKey } from '../../extension/key.ts';
import type { Machine } from '../../extension/machine.ts';
import { hosts, leaf } from '../../kernel/configuration/place.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import type { Shelf as Memory } from '../../kernel/record/record.ts';
import { wire } from '../../kernel/schema/schema.ts';
import type { Effect } from '../../plugin/plugin.ts';
import { levels, refresh } from './contract/levels.ts';
import { get, set, singleSet, singleUnset, unset } from './contract/settings.ts';
import { setting, taking } from './internal/application/foretold.ts';
import type {
    Born,
    Data,
    Homes,
    Plugins,
    Shelf,
    Values,
} from './internal/application/gateway/contract.ts';
import { named, prepare } from './internal/application/key.ts';
import { Inheritance } from './internal/application/levels.ts';
import { counted } from './internal/application/question.ts';
import { Settings } from './internal/application/settings.ts';
import type { Fleet } from './internal/application/steps.ts';
import { lead as led, take } from './internal/domain/block.ts';
import { forgotten, Kept } from './internal/infrastructure/files/kept.ts';
import { Store } from './internal/infrastructure/files/store.ts';
import { choices } from './internal/infrastructure/levels/choices.ts';
import { Library } from './internal/infrastructure/library/library.ts';

export { levelStore } from './internal/infrastructure/levels/choices.ts';

type Local = Fleet & {
    readonly memory: Memory;
    readonly open: (part: Extension) => (context: Context, name: string) => Promise<Machine>;
};

export type {
    Born,
    Data,
    Homes,
    Plugins,
    Shelf,
    Values,
} from './internal/application/gateway/contract.ts';

function showing(settings: Settings) {
    return defineCall({
        declaration: get,
        run: async (context, machine, input) => await settings.get(context, machine, input),
    });
}

function callsAlone(settings: Settings) {
    return [
        defineCall({
            declaration: singleSet,
            plan: async (context, machine, input) =>
                await setting(settings, { context, machine }, input),
            run: async (context, machine, input) => await settings.set(context, machine, input),
        }),
        showing(settings),
        defineCall({
            declaration: singleUnset,
            plan: async (context, machine, input) =>
                await taking(settings, { context, machine }, input.name),
            run: async (context, machine, input) => await settings.unset(context, machine, input),
        }),
    ];
}

function callsOf(settings: Settings, inheritance: Inheritance) {
    const { plans } = inheritance;
    return [
        defineCall({
            declaration: set,
            plan: async (context, machine, input) =>
                await inheritance.serial(async () => await plans.set(context, machine, input)),
            run: async (context, machine, input) =>
                await inheritance.serial(
                    async () => await inheritance.set(context, machine, input),
                ),
        }),
        showing(settings),
        counted(
            defineCall({
                declaration: unset,
                plan: async (context, machine, input) =>
                    await inheritance.serial(
                        async () => await plans.unset(context, machine, input),
                    ),
                run: async (context, machine, input) =>
                    await inheritance.serial(
                        async () => await inheritance.unset(context, machine, input),
                    ),
            }),
            inheritance,
        ),
        defineCall({
            declaration: levels,
            run: async (context, _machine, input) =>
                await inheritance.serial(async () => await inheritance.read(context, input.name)),
        }),
        defineCall({
            declaration: refresh,
            plan: async (context, machine, input) =>
                await inheritance.serial(
                    async () => await plans.refresh(context, machine, input.name),
                ),
            run: async (context, machine, input) =>
                await inheritance.serial(
                    async () => await inheritance.refresh(context, machine, input.name),
                ),
        }),
    ];
}

export function over(
    shelf: Shelf,
    values: Values,
    homes: Homes | undefined,
    given: readonly Effect[],
): Extension {
    return composed(shelf, values, homes, { given });
}
export function composed(
    shelf: Shelf,
    values: Values,
    homes: Homes | undefined,
    { given, local }: { readonly given: readonly Effect[]; readonly local?: Local | undefined },
): Extension {
    const settings = new Settings(shelf, values, homes, given);
    const inheritance: Inheritance | undefined =
        local === undefined
            ? undefined
            : new Inheritance({
                  ...local,
                  settings,
                  shelf,
                  effects: given.map((one) => one.name),
                  choices: choices(local.memory),
                  open: async (context, name) => await local.open(part)(context, name),
              });
    const part: Extension = {
        name: 'settings',
        summary:
            'The settings of a machine, each one a named value that is set, read and taken back.',
        grants: [runOnMachine],
        calls: inheritance === undefined ? callsAlone(settings) : callsOf(settings, inheritance),
        keys: [
            defineKey({
                name: 'settings',
                wanted: wire.map(wire.any()),
                prepare: async (context, machine, wanted, gone) =>
                    await prepare(settings, { context, machine }, wanted, gone),
                items: named,
            }),
        ],
    };
    return part;
}

// invariant: the brick gives its calls through the same API an extension does, and is handed the effect of every plugin
// of the store that has one; it reaches for neither, and names none. A setting is found in the plugins of the Library
// when the program hands them, as the plugin brick finds a plugin, and else in the store of the project. The values are
// kept in the data folder of an engine with no project when the program hands it, by the creation of each machine, and
// else in the project's `.spwn/settings`, by its name; each through the door it is handed, below that folder alone.
// Without a scoped home, a setting that keeps blocks is refused before writing anything.

export function compose(
    project: Files,
    given: readonly Effect[],
    library: { readonly [Each in keyof Plugins]?: Plugins[Each] | undefined } & {
        readonly born?: Born | undefined;
        readonly data?: Data | undefined;
        readonly homes?: Homes | undefined;
    },
    fleet?: {
        readonly listed: Fleet['names'];
        readonly stopped: Fleet['stopped'];
        readonly publicOpen: Local['open'];
        readonly shelf: Memory;
        readonly declared: (
            context: Context,
            machine: string,
            key: string,
            leaves: boolean,
        ) => Promise<readonly [string, string, boolean]>;
    },
): Extension {
    const store = new Store(project);
    const { born, data, manifests, plugin, plugins } = library;
    const shelf =
        plugin === undefined || plugins === undefined
            ? store
            : new Library({ manifests, plugin, plugins });
    const values = data === undefined || born === undefined ? store : new Kept(data, born);
    const local =
        fleet === undefined || born === undefined
            ? undefined
            : {
                  names: fleet.listed,
                  stopped: fleet.stopped,
                  born,
                  memory: fleet.shelf,
                  open: fleet.publicOpen,
                  wanted: async (context: Context, name: string) => {
                      const [, raw] = await fleet.declared(context, name, 'settings', true);
                      return raw;
                  },
              };
    return composed(shelf, values, library.homes, { given, local });
}

// value: the forgetting of the values an engine with no project kept in its data folder for one creation of a
// machine, which the program asks once the machine is deleted; none with no data folder.
export function forgetting(
    data: Data | undefined,
): ((context: Context, creation: string) => Promise<void>) | undefined {
    return data === undefined
        ? undefined
        : async (context, creation) => {
              await forgotten(data, context, creation);
          };
}

// value: a marked block of a space of the program led first in a text, and taken back from it, as a setting's block
// is written; damaged markers refuse, and every byte outside the block stays his.
export function lead(
    space: string,
    name: string,
    comment: string,
): readonly [
    lead: (text: string, body: string) => string,
    unlead: (text: string, body: string) => string,
] {
    const mark = { comment, name, space };
    return [(text, body) => led(text, mark, body)[0], (text, body) => take(text, mark, body)[0]];
}

// invariant: each channel writes only its own block in the shared ssh configuration.
export function spelled(
    program: {
        readonly folder: (path: string) => Promise<Files>;
        readonly self: string;
        readonly state: string;
    },
    own: (context: Context) => Promise<string>,
) {
    const { folder, state } = program;
    if (state === '' || program.self === '') {
        return;
    }
    const [leads, unlead] = lead('ssh', leaf, '#');
    const files = async (): Promise<Files> => await folder(state);
    return {
        hosts,
        lead: leads,
        own,
        path: state,
        program: program.self,
        state: files,
        unlead,
    };
}
