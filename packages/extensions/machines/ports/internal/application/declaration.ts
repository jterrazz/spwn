import {
    arrowsIcon,
    asArgument,
    asOption,
    asSwitch,
    defineCall,
    defineExtension,
    listing,
    machineSpace,
    onMachine,
    runOnMachine,
    takesNumber,
    takesURL,
} from '@spwn/core/extension';
import type { Call, Document, Extension, Input } from '@spwn/core/extension';

import {
    audiences,
    declare,
    https,
    list,
    routes,
    schemes,
    share,
    undeclare,
    unnamed,
    unshare,
} from '../../contract/ports.ts';
import { foretold } from './foretold.ts';
import { Ports } from './ports.ts';
import type { Bound } from './runner.ts';
import { brief, kept, stillServed } from './table.ts';

// value: what the declaration is handed by the composition: the bound each program is cut off at, and the presenter
// that draws the page.
export type Handed = { readonly bound: Bound; readonly drawn: (answer: string) => Document };

const port: Input = { as: asArgument, name: 'port', required: true, takes: takesNumber };

// value: how the command line offers `ports share`: the one call that asks its word, and only to the internet.
const shareCommand = {
    far: true,
    inputs: [port, { among: audiences, as: asOption, default: unnamed, name: 'to' }],
    names: true,
    on: onMachine,
    plans: true,
    question: {
        detail: 'Anyone on the internet reaches the port once it is shared, through its Mac when a guest has no Tailscale signed in; a private share asks nothing.',
        loses: 'Who could not reach the port, anyone on the internet, can reach it once shared.',
        title: 'Share this port with the internet?',
    },
    refuses: [
        'ports.not-a-port',
        'ports.reserved',
        'ports.unknown-audience',
        'ports.no-tailscale',
        'ports.signed-out',
        'ports.tailscale-unclear',
        'ports.taken',
        'ports.no-funnel-port',
        'ports.still-shared',
        'ports.refused',
        'ports.unreadable',
        'ports.machine-off',
    ],
} as const;

const unshareCommand = {
    far: true,
    inputs: [port],
    on: onMachine,
    plans: true,
    refuses: [
        'ports.not-a-port',
        'ports.not-shared',
        'ports.still-shared',
        'ports.unreadable',
        'ports.machine-off',
    ],
} as const;

const declareCommand = {
    far: true,
    inputs: [
        port,
        { among: routes, as: asOption, name: 'via', required: true },
        { as: asOption, name: 'url', takes: takesURL },
    ],
    on: onMachine,
    plans: true,
    refuses: [
        'ports.not-a-port',
        'ports.unknown-route',
        'ports.bad-url',
        'ports.unreadable',
        'ports.machine-off',
    ],
} as const;

const undeclareCommand = {
    far: true,
    inputs: [port],
    on: onMachine,
    plans: true,
    refuses: ['ports.not-a-port', 'ports.not-declared', 'ports.unreadable', 'ports.machine-off'],
} as const;

const httpsCommand = {
    far: true,
    inputs: [{ among: schemes, as: asArgument, name: 'state', required: true }],
    on: onMachine,
    plans: true,
    refuses: [
        'ports.unknown-scheme',
        'ports.no-tailscale',
        'ports.taken',
        'ports.still-shared',
        'ports.refused',
        'ports.unreadable',
        'ports.machine-off',
    ],
} as const;

// value: the six calls, each with its command, answered by one set of use cases.
function calls(used: Ports): readonly Call[] {
    return [
        defineCall({
            command: {
                bare: true,
                far: true,
                inputs: [{ as: asSwitch, name: 'all' }],
                on: onMachine,
                refuses: ['ports.unreadable', 'ports.machine-off'],
            },
            declaration: list,
            run: async (context, machine, input) => await used.list(context, machine, input),
        }),
        foretold(
            used,
            defineCall({
                command: shareCommand,
                declaration: share,
                plan: async (context, machine, input) =>
                    await used.plans.share(context, machine, input),
                run: async (context, machine, input) => await used.share(context, machine, input),
                sees: async (context, machine, input) => await used.shown(context, machine, input),
            }),
        ),
        defineCall({
            command: unshareCommand,
            declaration: unshare,
            plan: async (context, machine, input) =>
                await used.plans.unshare(context, machine, input),
            run: async (context, machine, input) => await used.unshare(context, machine, input),
        }),
        defineCall({
            command: declareCommand,
            declaration: declare,
            run: async (context, machine, input) => await used.declare(context, machine, input),
        }),
        defineCall({
            command: undeclareCommand,
            declaration: undeclare,
            run: async (context, machine, input) => await used.undeclare(context, machine, input),
        }),
        defineCall({
            command: httpsCommand,
            declaration: https,
            plan: async (context, machine, input) =>
                await used.plans.https(context, machine, input),
            run: async (context, machine, input) => await used.https(context, machine, input),
        }),
    ];
}

// value: the ports of a machine, each program they run cut off at the bound handed: what listens on it, and a share of
// a port beyond it, to its private network or to the internet through Tailscale on that machine.
export function declared(handed: Handed): Extension {
    const { bound, drawn } = handed;
    const used = new Ports(bound);
    return defineExtension({
        calls: calls(used),
        grants: [runOnMachine],
        histories: [
            {
                description:
                    'The ports of the machine Spwn shares and was told of, and the entries of the private network it owes a removal, its last word alone.',
                keeps: 1,
                name: kept,
                owes: stillServed,
            },
        ],
        jobs: [
            {
                every: 60,
                name: 'tailnet',
                why: 'a port shared on the private network is taken back once its server is gone',
                run: async (context, machine, at) => {
                    await used.tick(context, machine, at);
                },
            },
        ],
        name: 'ports',
        pages: [
            {
                acts: [share.name],
                answers: list.name,
                blocks: drawn,
                brief,
                icon: arrowsIcon,
                id: 'ports',
                order: 3,
                pattern: listing,
                title: 'Ports',
            },
        ],
        space: machineSpace,
        summary: 'See what listens on a machine, and share a port beyond it.',
    });
}
