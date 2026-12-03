import {
    asArgument,
    asSwitch,
    defineCall,
    defineExtension,
    freeGrammar,
    homeFiles,
    layersIcon,
    listing,
    machineSpace,
    onMachine,
    runOnMachine,
    takesText,
} from '@spwn/core/extension';
import type { Extension } from '@spwn/core/extension';

import { list, remove } from './contract/automations.ts';
import { list as listJobs, remove as removeJob } from './internal/application/automations.ts';
import { folder } from './internal/domain/automations.ts';
import { automations as drawn } from './page/automations.ts';

// invariant: an automation is a job a machine's job manager starts by itself. The extension reads them and removes
// one of the machine's user, through the handle alone: it has no grant of root, so nothing it does runs as root; the
// files it reads and removes are the user's `~/Library/LaunchAgents` alone, through the one door of files; and its
// removal asks the label typed again before anything runs.
export function automations(): Extension {
    return defineExtension({
        name: 'automations',
        summary: 'See what a machine runs with no window, and remove what should not.',
        space: machineSpace,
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
                    refuses: ['automations.no-job-manager', 'automations.unreadable'],
                },
            }),
            defineCall({
                declaration: remove,
                run: removeJob,
                command: {
                    far: true,
                    inputs: [
                        {
                            as: asArgument,
                            grammar: freeGrammar,
                            name: 'label',
                            required: true,
                            takes: takesText,
                        },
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
                        'automations.unreadable',
                        'automations.not-removed',
                    ],
                },
            }),
        ],
        pages: [
            {
                acts: [remove.name],
                answers: list.name,
                blocks: drawn,
                icon: layersIcon,
                id: 'automations',
                order: 6,
                pattern: listing,
                title: 'Automations',
            },
        ],
    });
}
