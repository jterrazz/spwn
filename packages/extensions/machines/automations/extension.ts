import {
    adapted,
    asArgument,
    asSwitch,
    defineCall,
    defineExtension,
    freeGrammar,
    homeFiles,
    layersIcon,
    listing,
    machineSpace,
    on,
    onMachine,
    runOnMachine,
    takesText,
} from '@spwn/core/extension';
import type { Command, Extension } from '@spwn/core/extension';

import { list, noJobManager, remove } from './contract/automations.ts';
import {
    asking,
    list as listJobs,
    removal,
    remove as removeJob,
} from './internal/application/automations.ts';
import { Marks } from './internal/application/marks.ts';
import { automations as drawn } from './internal/application/page.ts';
import { folder } from './internal/domain/automations.ts';

// value: how the command line offers a removal: on its label, typed again, with the question it asks first.
const removing: Omit<Command, 'call'> = {
    far: true,
    inputs: [
        { as: asArgument, grammar: freeGrammar, name: 'label', required: true, takes: takesText },
    ],
    names: true,
    on: onMachine,
    plans: true,
    question: {
        detail: 'The automation no longer runs on the machine.',
        loses: 'Its schedule and its history.',
        title: 'Remove this automation?',
    },
    refuses: [
        'automations.not-yours',
        'automations.spwns-own',
        'automations.outside',
        'automations.no-job-manager',
        'automations.machine-off',
        'automations.unreadable',
        'automations.not-removed',
    ],
};

// invariant: an automation is a job a machine's job manager starts by itself. The extension reads them and removes
// one of the machine's user, through the handle alone: it has no grant of root, so nothing it does runs as root; the
// files it reads and removes are the user's `~/Library/LaunchAgents` alone, through the one door of files; and its
// removal asks the label typed again before anything runs.
export function automations(): Extension {
    const marks = new Marks();
    return defineExtension({
        name: 'automations',
        summary: 'See what runs on a Mac with no window, and remove it from a guest Mac.',
        space: machineSpace,
        adapters: [adapted('jobs', [on('macos')])],
        grants: [runOnMachine, homeFiles],
        home: [folder],
        calls: [
            defineCall({
                declaration: list,
                run: listJobs,
                command: {
                    bare: true,
                    far: true,
                    inputs: [{ as: asSwitch, name: 'all' }],
                    on: onMachine,
                    refuses: [
                        'automations.no-job-manager',
                        'automations.machine-off',
                        'automations.unreadable',
                    ],
                },
            }),
            defineCall({
                command: removing,
                declaration: remove,
                plan: async (context, machine, input) =>
                    await removal(marks, context, machine, input),
                run: async (context, machine, input) =>
                    await removeJob(marks, context, machine, input),
                sees: asking(marks),
            }),
        ],
        pages: [
            {
                acts: [remove.name],
                answers: list.name,
                blocks: drawn,
                emptyWhen: [noJobManager],
                icon: layersIcon,
                id: 'automations',
                order: 6,
                pattern: listing,
                title: 'Automations',
            },
        ],
    });
}
