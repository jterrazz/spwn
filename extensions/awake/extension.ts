import {
    asArgument,
    asSwitch,
    dashboard,
    defineCall,
    defineExtension,
    machineSpace,
    onMachine,
    runAsRoot,
    runOnMachine,
    sunIcon,
    takesDuration,
    writesUnknown,
} from '@spwn/core/extension';
import type { AdminPlan, Extension } from '@spwn/core/extension';

import { keep, off, show } from './contract/awake.ts';
import { Awake, ends, freeLid, holdLid, lid } from './internal/application/awake.ts';
import { awake as drawn } from './page/awake.ts';

// value: why the writes of `pmset` cannot be said: macOS keeps the power settings of the system in a file it names.
const power = 'pmset writes the power settings of the system where macOS keeps them';

// value: the two plans, each asked of the engine by its name and never run here, a new value at each call that no
// one holds to change.
function admin(): readonly AdminPlan[] {
    return [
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
}

const refusing = ['awake.follows-its-mac', 'awake.not-a-mac', 'awake.unreadable'];

export function awake(): Extension {
    const a = new Awake();
    return defineExtension({
        name: 'awake',
        summary: 'Keep a machine from sleeping while work runs on it, and say when it is kept.',
        space: machineSpace,
        grants: [runOnMachine, runAsRoot],
        admin: admin(),
        calls: [
            defineCall({
                declaration: show,
                run: async (context, machine, input) => await a.show(context, machine, input),
                command: { bare: true, far: true, on: onMachine, refuses: refusing },
            }),
            defineCall({
                declaration: keep,
                run: async (context, machine, input) => await a.keep(context, machine, input),
                command: {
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
                },
            }),
            defineCall({
                declaration: off,
                run: async (context, machine, input) => await a.off(context, machine, input),
                command: {
                    far: true,
                    on: onMachine,
                    plans: true,
                    refuses: [
                        'awake.follows-its-mac',
                        'awake.not-kept',
                        'awake.not-a-mac',
                        'awake.unreadable',
                    ],
                },
            }),
        ],
        pages: [
            {
                acts: [keep.name, off.name],
                answers: show.name,
                blocks: drawn,
                brief: async (context, machine) => await a.brief(context, machine),
                icon: sunIcon,
                id: 'awake',
                order: 5,
                pattern: dashboard,
                title: 'Awake',
            },
        ],
        jobs: [{ name: 'guard', run: async (context, machine, at) => await a.guard(context, machine, at) }],
        histories: [
            { description: 'Why each keep-awake of the machine ended.', keeps: 50, name: ends },
            {
                description: 'Whether a hold of the lid may still be set, its last word alone.',
                keeps: 1,
                name: lid,
            },
        ],
        opens: async (context, machine) => await a.opens(context, machine),
        ends: async (context) => await a.ends(context),
    });
}
