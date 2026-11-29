import type { Contribution } from '../application/gateway/engine.ts';

/** Every extension of the program, in its order, with the space it adds to and the title of its entry; written by `make skeleton-generate` from the list of the program. */
export const contributions: readonly Contribution[] = [
    { name: 'accounts', space: 'machine', title: 'Accounts' },
    { name: 'activity', space: 'machine', title: 'Activity' },
    { name: 'awake', space: 'machine', title: 'Awake' },
    { name: 'automations', space: 'machine', title: 'Automations' },
    { name: 'bridge', space: 'agent', title: 'Bridge' },
    { name: 'ports', space: 'machine', title: 'Ports' },
    { name: 'storage', space: 'machine', title: 'Storage' },
];
