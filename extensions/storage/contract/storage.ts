import {
    changed,
    defineConfiguration,
    failed,
    Mode,
    notFound,
    refused,
    wire,
} from '@spwn/core/extension';

import { cacheFolder, emptied, listed, moving, spelled } from './acts.ts';

// value: one folder of a machine's home its tool rebuilds that was not sized, by its path from the home, and why.
export const unread = wire.document('', { folder: wire.text(), why: wire.text() });

// value: why a folder was not sized, one of two words: the machine could not read it, or sizing it took longer than
// the bound.
export const couldNotRead = 'unreadable';
export const tooSlow = 'too-slow';

// value: one folder of a machine's home its tool rebuilds: the plugin it is the cache of, what goes when it is freed,
// and the megabytes it holds. A folder that is not there is no row.
export const rebuildable = wire.document('', {
    plugin: wire.text(),
    goes: wire.text(),
    size: wire.integer(),
});

// value: what a machine keeps, in megabytes: its own disk, a Mac's the volume its data is on, the images the host
// keeps, none for a virtual machine, which keeps none of its own, what of its home its tools rebuild, each folder by the plugin it is the cache of, and the folders of those that were not sized, and why.
// The volume is said of the host alone, as `images.list` names the one each image is on: the two say whether `used`
// holds them.
export const usage = wire.document('', {
    machine: wire.text(),
    used: wire.integer(),
    free: wire.integer(),
    images: wire.integer(),
    rebuilt: wire.list(rebuildable),
    unread: wire.list(unread),
    volume: wire.sometimes(wire.text()),
});

export const freed = wire.document('', { machine: wire.text(), free: wire.integer() });

// value: what the key `storage` of a Machinefile declares: the megabytes a machine keeps free.
export const wanted = wire.document('', { free: wire.integer() });

// value: what an erase took: the folders of the plugin that went, by their path from the home.
export const erased = wire.document('', {
    machine: wire.text(),
    plugin: wire.text(),
    erased: wire.list(wire.text()),
});

// value: what a move did: the folder the plugin left, and where it landed, each by its path from the home.
export const moved = wire.document('', {
    machine: wire.text(),
    plugin: wire.text(),
    from: wire.text(),
    to: wire.text(),
});

// value: how the program runs this extension: its section of the configuration, set by the file of the project or
// by `SPWN_STORAGE_IMAGES` and `SPWN_STORAGE_NEARLY_FULL`. It is not what a machine keeps free: that is the key.
export const configuration = defineConfiguration({
    fields: {
        images: {
            default: '.spwn/images',
            help: 'the one folder of this host storage measures as images, everything in it counted; an image kept elsewhere, as the disks of Tart are, is not counted',
            json: 'images',
            kind: 'text',
        },
        nearlyFull: {
            default: '10',
            help: 'the percentage of a disk that must stay free before it is said nearly full',
            json: 'nearly-full',
            kind: 'number',
        },
    },
    summary: 'How storage runs on this host.',
});

export const notLeft = new Mode({
    code: 'storage.not-misplaced',
    repair: 'only npm supports moving data. Check that .npm exists and that .npmrc sets cache to a separate folder under the home',
    type: notFound,
    when: 'Spwn found no folder it can move for this plugin',
});

export const unsaid = new Mode({
    code: 'storage.unsaid',
    repair: "set the place in the tool's settings as a path below the home, then run it again",
    type: failed,
    when: "the tool's settings do not say where it keeps its folder now as a path below the home, so nothing moved",
});

export const held = new Mode({
    code: 'storage.held',
    repair: 'move or erase what is there yourself, then run it again',
    type: refused,
    when: 'something is already where the tool keeps its folder now, which a move never replaces, so nothing moved',
});

export const notMoved = new Mode({
    code: 'storage.not-moved',
    repair: 'put right what the cause above names, such as too little free space or a program that holds the folder, then run it again',
    type: failed,
    when: 'the folder could not be moved whole, and what did not land is still where it was',
});

export const noData = new Mode({
    code: 'storage.no-data',
    repair: 'name a plugin whose data the Storage page shows',
    type: notFound,
    when: 'the plugin keeps nothing in the home that an erase takes',
});

export const linked = new Mode({
    code: 'storage.linked',
    repair: 'check that the machine is reachable and the path is readable and contains no links before retrying',
    type: refused,
    when: 'Spwn could not verify that the folder and its parents are free of links, so nothing changed',
});

export const homeless = new Mode({
    code: 'storage.no-home',
    repair: 'check that the machine is running, then run it again',
    type: refused,
    when: 'the home of the machine could not be opened, so nothing changed',
});

export const machineOff = new Mode({
    code: 'storage.machine-off',
    repair: 'start it with `spwn machines start <machine>`, then run it again',
    type: refused,
    when: 'the machine is stopped, so nothing of its home could be read and nothing changed',
});

export const machineUnmade = new Mode({
    code: 'storage.machine-unmade',
    repair: 'wait until it is made; if its make failed, delete it with `spwn machines delete <machine>`, then make it with `spwn machines create <machine>`',
    type: refused,
    when: 'the machine is not made yet, so nothing of it could be read and nothing changed',
});

const resting = [machineOff, machineUnmade];

export const untold = new Mode({
    code: 'storage.untold',
    repair: 'look at the folder, then erase it by hand',
    type: refused,
    when: 'the disk does not say when the folder was made, so Spwn cannot tell it from another put at its place, and nothing was erased',
});

export const replaced = new Mode({
    code: 'storage.replaced',
    repair: 'look at what is there now, then run it again',
    type: refused,
    when: 'another folder took the place of the one Spwn was about to erase, so it was left there',
});

export const notErased = new Mode({
    code: 'storage.not-erased',
    repair: 'check what holds it, then run it again',
    type: failed,
    when: 'the folder could not be erased whole',
});

export const unreadable = new Mode({
    code: 'storage.unreadable',
    repair: 'check that the machine is running, then run it again',
    type: failed,
    when: 'the disk of the machine, or the folder of its images, could not be read',
});

export const notFreed = new Mode({
    code: 'storage.not-freed',
    repair: 'check each folder it names on the machine, then run it again',
    type: failed,
    when: 'a cache folder was not cleared whole, so no space is said freed',
});

export type Unread = { readonly folder: string; readonly why: string };

export type Rebuildable = { readonly plugin: string; readonly goes: string; readonly size: number };

export type Usage = {
    readonly machine: string;
    readonly used: number;
    readonly free: number;
    readonly images: number;
    readonly rebuilt: readonly Rebuildable[];
    readonly unread: readonly Unread[];
    readonly volume?: string;
};

export type Freed = { readonly machine: string; readonly free: number };

export type Wanted = { readonly free: number };

export type Erased = {
    readonly machine: string;
    readonly plugin: string;
    readonly erased: readonly string[];
};

export type Moved = {
    readonly machine: string;
    readonly plugin: string;
    readonly from: string;
    readonly to: string;
};

// value: what an erase takes: one plugin's, named by the plugin.
export const pluginInput = {
    plugin: { help: 'the plugin whose data is erased', how: 'argument' },
} as const;

// value: what a move takes: the folder one plugin left, named by the plugin.
export const leftInput = {
    plugin: { help: 'the plugin whose folder is moved', how: 'argument' },
} as const;

export type PluginInput = { readonly plugin: string };

export type FolderInput = { readonly folder: string };

export const usageOf = {
    answers: usage,
    errors: [unreadable, machineUnmade],
    example: 'storage show dev',
    inputs: {},
    mark: 'reads',
    name: 'storage.show',
    summary:
        "Read what a machine's disk holds and has free, what its tools can rebuild, and what the images folder of this host holds.",
} as const;

export const homeCache = new Mode({
    code: 'storage.home-cache',
    repair: 'run it again with --folder .cache and --yes to empty .cache whole. On another machine, leave --folder out to empty every folder the question names',
    type: refused,
    when: '--folder takes .cache alone, and on This Mac a free empties nothing until its owner types it, never on a yes alone',
});

// value: what a free takes: the folder of the home it empties, typed by the owner on This Mac.
export const folderInput = {
    folder: {
        help: 'the one folder of the home to empty, `.cache`, which every program of the user shares: This Mac empties nothing until it is typed',
        how: 'flag',
    },
} as const;

// invariant: a free that types a folder names one of the home of the Mac that answers, so a paired Mac, whose free its
// command makes far, is refused it before it runs: it never empties a folder of This Mac.
export const free = {
    answers: freed,
    confirm: (input: FolderInput) => ({
        consequence: `everything in ${emptied(input.folder).join(', ')} of the home, which its tools fetch or build again${emptied(input.folder).includes(cacheFolder) ? '; every program of the user shares .cache' : ''}; close what uses it first`,
    }),
    errors: [unreadable, machineUnmade, notFreed, homeCache, changed],
    example: 'storage free --on dev --yes',
    here: (input: FolderInput) => input.folder !== '',
    inputs: folderInput,
    mark: 'plans',
    name: 'storage.free',
    summary: 'Free what a machine can rebuild, and answer what is free after.',
} as const;

export const erase = {
    answers: erased,
    confirm: (input: PluginInput) => ({
        consequence: `what ${input.plugin} keeps in the home, which nothing rebuilds: ${listed(input.plugin)}`,
    }),
    errors: [noData, ...resting, linked, homeless, untold, spelled, replaced, notErased, changed],
    example: 'storage erase npm --confirm npm',
    inputs: pluginInput,
    mark: 'plans',
    name: 'storage.erase',
    names: 'plugin',
    summary:
        'Erase what one plugin keeps in the home of the machine, back to nothing, once its name is typed again.',
} as const;

export const move = {
    answers: moved,
    confirm: (input: PluginInput) => ({
        consequence: `the folder ${input.plugin} left in the home, each file copied, checked and only then removed: ${moving(input.plugin)}`,
    }),
    errors: [notLeft, ...resting, linked, homeless, unsaid, held, notMoved, changed],
    example: 'storage move npm --confirm npm',
    inputs: leftInput,
    mark: 'plans',
    name: 'storage.move',
    names: 'plugin',
    summary:
        'Move the folder a plugin left in the home of the machine to where its tool says it keeps it now, once its name is typed again.',
} as const;
