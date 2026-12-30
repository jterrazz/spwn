import type { Contribution } from '../application/gateway/engine.ts';

/** Every extension of the program, in its order, with the names it declares that an engine answers and the title of its entry; written by `make generate` from the list of the program. */
export const contributions: readonly Contribution[] = [
    {
        checks: ['expired'],
        histories: [],
        listed: { icon: 'key', order: 4 },
        name: 'accounts',
        outline: false,
        title: 'Accounts',
    },
    {
        checks: ['overloaded'],
        histories: ['samples'],
        listed: { icon: 'pulse', order: 1 },
        name: 'activity',
        outline: false,
        title: 'Activity',
    },
    {
        checks: [],
        histories: ['ends', 'lid'],
        listed: { icon: 'sun', order: 5 },
        name: 'awake',
        outline: false,
        title: 'Awake',
    },
    {
        checks: [],
        histories: [],
        listed: { icon: 'layers', order: 6 },
        name: 'automations',
        outline: false,
        title: 'Automations',
    },
    {
        checks: [],
        histories: ['ports'],
        listed: { icon: 'arrows', order: 3 },
        name: 'ports',
        outline: false,
        title: 'Ports',
    },
    {
        checks: ['server'],
        histories: ['check', 'watched'],
        listed: { icon: 'server', order: 8 },
        name: 'servers',
        outline: false,
        title: 'Servers',
    },
    {
        checks: ['nearly-full'],
        histories: [],
        listed: { icon: 'database', order: 2 },
        name: 'storage',
        outline: false,
        title: 'Storage',
    },
];
