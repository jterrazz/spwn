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

import * as contract from './contract/activity.ts';
import { Work } from './internal/application/work.ts';
import { kernel } from './internal/infrastructure/kernel/meter.ts';
import { every, page } from './page/activity.ts';

// value: the extension: a grant, a call, a page of blocks that says a line, a check, a job, a history, a section of
// the configuration; no kind and no key.
export function activity(): Extension {
    const work = new Work(kernel);
    return defineExtension({
        calls: [
            defineCall({
                command: {
                    bare: true,
                    far: true,
                    inputs: [
                        {
                            among: contract.spans,
                            as: asOption,
                            default: contract.spans[0] ?? '',
                            name: 'span',
                        },
                    ],
                    on: onMachine,
                    refuses: ['activity.unreadable', 'activity.unknown-span'],
                },
                declaration: contract.read,
                run: async (context, machine, input) => await work.read(context, machine, input),
            }),
        ],
        checks: [{ name: 'overloaded', read: work.overloaded }],
        configuration: contract.configuration,
        grants: [runOnMachine],
        histories: [
            {
                description: "The samples of a machine's activity, the newest last.",
                keeps: contract.kept,
                name: contract.samples,
            },
        ],
        jobs: [{ name: 'sample', run: work.sample }],
        name: 'activity',
        pages: [
            {
                answers: contract.read.name,
                blocks: page,
                brief: work.brief,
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
