import {
    adapted,
    asArgument,
    asSwitch,
    dashboard,
    defineCall,
    defineExtension,
    machineSpace,
    on,
    onMachine,
    runAsRoot,
    runOnMachine,
    sunIcon,
    takesDuration,
    writesUnknown,
} from '@spwn/core/extension';
import type { AdminPlan, Command, Extension, History } from '@spwn/core/extension';

import { followsItsMac, keep, notAMac, off, show } from './contract/awake.ts';
import { Awake, ends, freeLid, holdLid, lid, lidOwed } from './internal/application/awake.ts';
import { awake as drawn } from './internal/application/page.ts';

// value: why the writes of `pmset` cannot be said: macOS keeps the power settings of the system in a file it names.
const power = 'pmset writes the power settings of the system where macOS keeps them';

// value: the two plans, each asked of the engine by its name and never run here.
const admin: readonly AdminPlan[] = [
    {
        does: [
            writesUnknown(
                'keep the Mac awake with its lid closed',
                ['pmset', '-a', 'disablesleep', '1'],
                power,
            ).asRoot(),
        ],
        name: holdLid,
    },
    {
        does: [
            writesUnknown(
                'let the Mac sleep again when its lid closes',
                ['pmset', '-a', 'disablesleep', '0'],
                power,
            ).asRoot(),
        ],
        name: freeLid,
    },
];

// value: how the command line offers each call.
const showing: Omit<Command, 'call'> = {
    bare: true,
    far: true,
    on: onMachine,
    refuses: ['awake.follows-its-mac', 'awake.not-a-mac', 'awake.unreadable'],
};

const keeping: Omit<Command, 'call'> = {
    far: true,
    inputs: [
        { as: asArgument, name: 'for', required: true, takes: takesDuration },
        { as: asSwitch, name: 'lid' },
        { as: asSwitch, name: 'battery' },
    ],
    on: onMachine,
    plans: true,
    refuses: [
        'awake.follows-its-mac',
        'awake.out-of-bounds',
        'awake.lid-refused',
        'awake.lid-not-held',
        'awake.no-battery',
        'awake.unplugged',
        'awake.battery-low',
        'awake.not-a-mac',
        'awake.unreadable',
    ],
};

const ending: Omit<Command, 'call'> = {
    far: true,
    on: onMachine,
    plans: true,
    refuses: [
        'awake.follows-its-mac',
        'awake.not-kept',
        'awake.lid-still-held',
        'awake.not-a-mac',
        'awake.unreadable',
    ],
};

const histories: readonly History[] = [
    { description: 'Why each keep-awake of the machine ended.', keeps: 50, name: ends },
    {
        description: 'Whether a hold of the lid may still be set, its last word alone.',
        keeps: 1,
        name: lid,
        owes: lidOwed,
    },
];

// invariant: a keep-awake is held for the program that asked it, in one value of the use cases a composition makes:
// its calls, its brief, its job and its opening and ending all reach the same holds.
export function awake(): Extension {
    const a = new Awake();
    return defineExtension({
        name: 'awake',
        summary: 'Keep a Mac from sleeping when idle for a set time, and say when it is kept.',
        space: machineSpace,
        adapters: [adapted('power', [on('macos.host')])],
        grants: [runOnMachine, runAsRoot],
        admin,
        calls: [
            defineCall({
                declaration: show,
                run: async (c, m, i) => await a.show(c, m, i),
                command: showing,
            }),
            defineCall({
                declaration: keep,
                run: async (c, m, i) => await a.keep(c, m, i),
                command: keeping,
            }),
            defineCall({
                declaration: off,
                run: async (c, m, i) => await a.off(c, m, i),
                command: ending,
            }),
        ],
        pages: [
            {
                acts: [keep.name, off.name],
                answers: show.name,
                blocks: drawn,
                brief: async (context, machine) => await a.brief(context, machine),
                emptyWhen: [followsItsMac, notAMac],
                icon: sunIcon,
                id: 'awake',
                order: 5,
                pattern: dashboard,
                title: 'Awake',
            },
        ],
        jobs: [
            {
                every: 60,
                name: 'guard',
                why: 'a keep-awake is let go when the battery runs low, whoever looks',
                run: async (context, machine, at) => {
                    await a.guard(context, machine, at);
                },
            },
        ],
        histories,
        opens: async (context, machine) => {
            await a.opens(context, machine);
        },
        ends: async (context) => {
            await a.ends(context);
        },
        leaves: a.leaves,
    });
}
