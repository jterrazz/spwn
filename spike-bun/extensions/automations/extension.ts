import { bound } from '../../core/extension/extension.js';
import type { Extension } from '../../core/extension/extension.js';
import { list, remove } from './application.js';
import { List, Remove } from './contract.js';

// invariant: an automation is a job a machine's job manager starts by itself. The extension reads them and removes
// one of the machine's user, through the handle alone: nothing it does runs as root, and its removal asks the label
// typed again before anything runs.
export const automations: Extension = {
    calls: [bound(List, list), bound(Remove, remove)],
    commands: [
        { call: List.name, far: true },
        { call: Remove.name, far: true, names: true, plans: true },
    ],
    name: 'automations',
    summary: 'See what a machine runs with no window, and remove what should not.',
};
