import {
    asOption,
    dashboard,
    defineCall,
    defineExtension,
    machineSpace,
    onMachine,
    pulseIcon,
    runOnMachine,
} from '@spwn/core/extension';
import type { Extension } from '@spwn/core/extension';

import {
    cause,
    configuration,
    read as declaration,
    kept,
    samples,
    spans,
} from './contract/activity.ts';
import { Causes } from './internal/application/cause.ts';
import { brief, overloaded, read, Work } from './internal/application/work.ts';
import { kernel } from './internal/infrastructure/kernel/meter.ts';
import { every, page } from './internal/infrastructure/page/activity.ts';

function causing(causes: Causes): NonNullable<Extension['calls']>[number] {
    return defineCall({
        command: { on: onMachine, refuses: ['activity.unreadable'] },
        declaration: cause,
        run: async (context, machine) => await causes.read(context, machine),
    });
}

// value: the extension: a grant, two calls, a page of blocks that says a line, a check, a job, a history, a section of
// the configuration; no kind and no key.
// value: the seconds a sample of a machine may take, its programs read one after another.
const sampleBound = 20;

export function activity(): Extension {
    const work = new Work(kernel);
    return defineExtension({
        calls: [
            defineCall({
                command: {
                    bare: true,
                    far: true,
                    inputs: [{ among: spans, as: asOption, default: spans[0] ?? '', name: 'span' }],
                    on: onMachine,
                    refuses: ['activity.unreadable', 'activity.unknown-span'],
                },
                declaration,
                run: read,
            }),
            causing(new Causes(kernel)),
        ],
        // value: judged from the samples in the memory, so it costs nothing to read.
        checks: [{ fresh: { after: [], most: 0 }, name: 'overloaded', read: overloaded }],
        configuration,
        grants: [runOnMachine],
        histories: [
            {
                description: "The samples of a machine's activity, the newest last.",
                keeps: kept,
                name: samples,
            },
        ],
        jobs: [
            // invariant: a sample is held to a bound of its own, past the 2 s of a reading, since `netstat -ib` alone
            // took 5 s on a Mac whose addresses are looked up by name: cut there, no sample was ever read.
            {
                acts: { bound: sampleBound },
                every: 60,
                name: 'sample',
                why: 'the owner sees how busy the machine was while no window was open, and is told when it stays overloaded',
                run: async (context, machine, at) => {
                    await work.sample(context, machine, at);
                },
            },
        ],
        name: 'activity',
        pages: [
            {
                answers: declaration.name,
                blocks: page,
                brief,
                every,
                icon: pulseIcon,
                id: 'activity',
                order: 1,
                pattern: dashboard,
                title: 'Activity',
            },
        ],
        space: machineSpace,
        summary: 'See how hard a machine works, now and over the last hours.',
    });
}
