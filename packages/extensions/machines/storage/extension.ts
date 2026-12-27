import {
    asArgument,
    asOption,
    asSwitch,
    dashboard,
    databaseIcon,
    defineCall,
    defineExtension,
    defineKey,
    hostFiles,
    machineSpace,
    onMachine,
    runOnMachine,
} from '@spwn/core/extension';
import type { Call, Command, Extension } from '@spwn/core/extension';

import { cacheFolder, fetchedImages, rebuilt } from './contract/acts.ts';
import { configuration, erase, free, move, usageOf, wanted } from './contract/storage.ts';
import { erase as erasing, shown as marking, move as moving } from './internal/application/acts.ts';
import { Disk, nearlyFull, plan } from './internal/application/disk.ts';
import { Foretold } from './internal/application/foretold.ts';
import { free as freed } from './internal/application/free.ts';
import { storage as drawn } from './internal/application/page.ts';
import { InUse } from './internal/application/use.ts';
import { leftWhole } from './internal/domain/using.ts';
import { Host } from './internal/infrastructure/local/folder.ts';
import { sizing, within } from './internal/infrastructure/timer/bound.ts';

type Commanded = Omit<Command, 'call'>;

const shown: Commanded = {
    bare: true,
    far: true,
    inputs: [{ as: asSwitch, name: 'all', owed: true }],
    on: onMachine,
    refuses: ['storage.unreadable', 'storage.machine-off', 'storage.machine-unmade'],
};

const freeing: Commanded = {
    confirms: true,
    far: true,
    inputs: [
        { as: asArgument, many: true, name: 'plugin', of: 'plugins', owed: true },
        { among: [cacheFolder, fetchedImages], as: asOption, name: 'folder' },
    ],
    on: onMachine,
    plans: true,
    question: {
        detail: `With no folder typed, everything in ${rebuilt.join(', ')} of the home is deleted. With .cache typed, that folder alone is, and on This Mac it is the only one. With images typed, the images fetched for machines that nothing uses any more are, but one Spwn cannot prove it fetched stays, and so does one whose disk a machine may share.`,
        loses: 'Caches and downloads, which tools fetch or build again. Every program of the user shares .cache. Close what uses it first.',
        title: 'Free this space?',
    },
    refuses: [
        'storage.unreadable',
        'storage.machine-off',
        'storage.machine-unmade',
        'storage.not-freed',
        'storage.home-cache',
    ],
};

const erasingData: Commanded = {
    inputs: [{ as: asArgument, name: 'plugin', of: 'plugins', required: true }],
    names: true,
    on: onMachine,
    plans: true,
    question: {
        detail: 'What the plugin keeps in the home of the machine is deleted.',
        loses: 'Its data, which nothing rebuilds.',
        title: 'Erase the data of this plugin?',
    },
    refuses: [
        'storage.no-data',
        'storage.machine-off',
        'storage.machine-unmade',
        'storage.linked',
        'storage.no-home',
        'storage.untold',
        'storage.other-spelling',
        'storage.replaced',
        'storage.not-erased',
    ],
};

const movingLeft: Commanded = {
    inputs: [{ as: asArgument, name: 'plugin', of: 'plugins', required: true }],
    names: true,
    on: onMachine,
    plans: true,
    question: {
        detail: 'The folder moves to where its tool keeps it now, each file checked before the old one goes.',
        loses: 'Nothing: a file that did not land stays where it was.',
        title: 'Move the folder this plugin left?',
    },
    refuses: [
        'storage.not-misplaced',
        'storage.machine-off',
        'storage.machine-unmade',
        'storage.linked',
        'storage.no-home',
        'storage.unsaid',
        'storage.held',
        'storage.not-moved',
    ],
};

function calls(disk: Disk, use: InUse): readonly Call[] {
    const foretold = new Foretold(disk);
    return [
        defineCall({
            command: shown,
            declaration: usageOf,
            run: async (context, machine) => await disk.usage(context, machine),
        }),
        defineCall({
            command: freeing,
            declaration: free,
            plan: foretold.free,
            run: freed,
            sees: use.asking,
        }),
        defineCall({
            command: erasingData,
            declaration: erase,
            plan: foretold.erase,
            run: erasing,
            sees: marking,
        }),
        defineCall({ command: movingLeft, declaration: move, plan: foretold.move, run: moving }),
    ];
}

// value: the extension that reads what a machine's disk keeps, frees what it can rebuild, and erases or moves what
// the home of the machine keeps, ported from `packages/extensions/machines/storage/extension.go`.
export function storage(): Extension {
    const disk = new Disk({ bound: within(sizing), images: new Host() });
    const use = new InUse(within(sizing));
    return defineExtension({
        calls: calls(disk, use),
        checks: [
            {
                name: 'nearly-full',
                read: nearlyFull,
                settledBy: ['storage.erase', 'storage.free', 'storage.move'],
            },
        ],
        configuration,
        grants: [runOnMachine, hostFiles],
        keys: [defineKey({ left: leftWhole, name: 'storage', notices: use.planned, plan, wanted })],
        name: 'storage',
        pages: [
            {
                acts: [free.name, erase.name, move.name],
                answers: usageOf.name,
                blocks: drawn,
                icon: databaseIcon,
                id: 'storage',
                order: 2,
                pattern: dashboard,
                title: 'Storage',
            },
        ],
        space: machineSpace,
        summary:
            'See what a machine keeps, free what it can rebuild, and erase or move what the home of the machine keeps.',
    });
}
