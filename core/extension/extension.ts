import type { Context } from '../kernel/confirmation/context.ts';
import { adaptedFields, adapterFields, soundParts } from './adapter.ts';
import type { Adapted } from './adapter.ts';
import {
    adminFields,
    checkFields,
    closed,
    closedCommand,
    commandFields,
    historyFields,
    outlineFields,
    pageFields,
} from './closed.ts';
import type { Call, Command } from './command.ts';
import type { Check, History, Job, Kind } from './concepts.ts';
import type { Key } from './key.ts';
import type { AdminPlan, Machine } from './machine.ts';
import type { Icon, Page } from './page.ts';
import type { Section } from './vocabulary.ts';

// value: the number every manifest carries, said once for both faces, in `display.ts`, which imports nothing.
export { api } from './display.ts';

// value: the space an extension adds a capability to. Beta 1.0 is the Machine space alone; the two others return to
// the API with their spaces.
export type Space = 'machine';

// value: the computers Spwn knows, and what each one is made of.
export const machineSpace: Space = 'machine';

// value: what an extension reaches beyond the documents it is handed. What it does not declare is refused.
export type Grant = 'home-files' | 'host-files' | 'run-as-root' | 'run-on-machine';

// value: run a command on the machine, through the handle; a key needs it, since its steps run there.
export const runOnMachine: Grant = 'run-on-machine';
// value: read and write files of the host: in its adapters, and through the home of This Mac.
export const hostFiles: Grant = 'host-files';
// value: ask the engine, through the handle, to run as root a plan the extension declares in `admin`: the engine runs
// it through the one port of root, which asks the owner once for every step of the plan.
export const runAsRoot: Grant = 'run-as-root';
// value: read and remove plain files of the folders of the home the extension names in `home`, and say whether a
// program is installed at a path, through the handle and the one door of files of the machine.
export const homeFiles: Grant = 'home-files';

// value: a page an outline will give: its id, and the title, the icon and the place the tree lists it under, as a
// written page says them.
export type Outlined = {
    readonly id: string;
    readonly title: string;
    readonly icon: Icon;
    readonly order: number;
};

// value: the names an outline will give, concept by concept, and what it waits for: each thing it will give that no
// concept of the API holds yet, in a few words.
export type Outline = {
    readonly kinds?: readonly string[];
    readonly calls?: readonly string[];
    readonly keys?: readonly string[];
    readonly pages?: readonly Outlined[];
    readonly checks?: readonly string[];
    readonly configuration?: readonly string[];
    readonly awaits?: readonly string[];
};

// value: everything one extension adds to the program, as one value: each field is a concept of the core, always in
// this order, and an absent field is an absent contribution.
export type Extension = {
    // invariant: lowercase, and the prefix of every call it binds.
    readonly name: string;
    // invariant: one sentence.
    readonly summary: string;
    // invariant: the space the extension adds a capability to, one of the three. A brick of the core that gives
    // through this value says none: its folder is its space.
    readonly space?: Space;
    // value: the extension is off for a machine until its owner turns it on there: the default of its switch. One
    // not marked is on wherever nothing turned it off.
    readonly opt?: boolean;
    // value: the parts of the extension that vary by system or by role, each with its adapters placed on layers (plan
    // amendment 159): where the extension applies is derived from them, and a machine it does not apply to lists none
    // of its pages, draws no switch for it and refuses its calls. One that adapts nothing applies to every machine.
    readonly adapters?: readonly Adapted[];
    readonly grants?: readonly Grant[];
    // value: the plans of admin steps the extension needs root for, each by its name, under the grant `run-as-root`,
    // as the manifest of a plugin says `needs: sudo`: what it declares is the whole of what may ever run as root for it.
    readonly admin?: readonly AdminPlan[];
    // value: the folders of the home of the machine's user the extension reads and removes plain files of, each a
    // clean path below the home, under the grant `home-files`: through the one door of files, and in no other folder.
    readonly home?: readonly string[];
    readonly kinds?: readonly Kind[];
    readonly calls?: readonly Call[];
    // value: the commands of the calls the extension owes; a written call carries its own.
    readonly commands?: readonly Command[];
    readonly keys?: readonly Key[];
    readonly pages?: readonly Page[];
    readonly checks?: readonly Check[];
    readonly jobs?: readonly Job[];
    readonly histories?: readonly History[];
    // value: what the extension sets right on the Mac the engine runs on as the engine opens, before it takes a call:
    // what an engine killed with no word left set.
    readonly opens?: (context: Context, machine: Machine) => Promise<void>;
    // value: what the extension lets go as the engine ends: the engine runs it, and waits for it, before it exits.
    readonly ends?: (context: Context) => Promise<void>;
    // value: what the extension keeps alive on a machine and lets go as its switch turns off there, which the engine
    // runs once and waits for: a hold nobody can see any more is never left behind. It uninstalls nothing.
    readonly leaves?: (context: Context, machine: Machine) => Promise<void>;
    // value: how the program runs this extension: the section of the configuration it declares, named after it. It
    // is not a setting, which is a state of a machine, nor a key, which is what a machine should be.
    readonly configuration?: Section;
    // value: what the extension will give, by name, while nothing of it is written. An extension that carries one is
    // an outline: a program lists it, the core keeps its names from every other, and holds nothing else of it.
    readonly outline?: Outline;
};

// value: every field an extension is, in the order the value says them.
const extensionFields = [
    'name',
    'summary',
    'space',
    'opt',
    'adapters',
    'grants',
    'admin',
    'home',
    'kinds',
    'calls',
    'commands',
    'keys',
    'pages',
    'checks',
    'jobs',
    'histories',
    'opens',
    'ends',
    'leaves',
    'configuration',
    'outline',
];

// value: the one entry a program lists for an extension: the value as it is written, its literal names kept, and a
// field it does not name refused in a sentence.
export function defineExtension<const E extends Extension>(extension: E): E {
    closed('defineExtension', 'an extension', extension, extensionFields);
    for (const command of extension.commands ?? []) {
        closedCommand('defineExtension', command, commandFields);
    }
    for (const check of extension.checks ?? []) {
        closed('defineExtension', 'a check', check, checkFields);
    }
    for (const history of extension.histories ?? []) {
        closed('defineExtension', 'a history', history, historyFields);
    }
    if (extension.outline !== undefined) {
        closed('defineExtension', 'an outline', extension.outline, outlineFields);
    }
    for (const plan of extension.admin ?? []) {
        closed('defineExtension', 'a plan of admin', plan, adminFields);
    }
    for (const page of extension.pages ?? []) {
        closed('defineExtension', 'a page', page, pageFields);
    }
    for (const part of extension.adapters ?? []) {
        closed('defineExtension', 'an adapted part', part, adaptedFields);
        for (const adapter of part.by) {
            closed('defineExtension', 'an adapter', adapter, adapterFields);
        }
    }
    soundParts('defineExtension', extension.adapters ?? []);
    return extension;
}
