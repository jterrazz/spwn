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
import type { Call, Extension, Input } from '@spwn/core/extension';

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
} from './contract/ports.ts';
import { Ports } from './internal/application/ports.ts';
import { brief, kept } from './internal/application/table.ts';
import { ports as drawn } from './page/ports.ts';

const port: Input = { as: asArgument, name: 'port', required: true, takes: takesNumber };

// value: how the command line offers `ports share`: the one call that asks its word, and only to the internet.
const shareCommand = {
    far: true,
    inputs: [port, { among: audiences, as: asOption, default: unnamed, name: 'to' }],
    names: true,
    on: onMachine,
    plans: true,
    question: {
        detail: 'Anyone on the internet reaches the port once it is shared; a private share asks nothing.',
        loses: 'Who could not reach the port, anyone on the internet, can reach it once shared.',
        title: 'Share this port with the internet?',
    },
    refuses: [
        'ports.not-a-port',
        'ports.reserved',
        'ports.unknown-audience',
        'ports.no-tailscale',
        'ports.signed-out',
        'ports.taken',
        'ports.no-funnel-port',
        'ports.still-shared',
        'ports.refused',
        'ports.unreadable',
    ],
} as const;

const unshareCommand = {
    far: true,
    inputs: [port],
    on: onMachine,
    plans: true,
    refuses: ['ports.not-a-port', 'ports.not-shared', 'ports.still-shared', 'ports.unreadable'],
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
    refuses: ['ports.not-a-port', 'ports.unknown-route', 'ports.unreadable'],
} as const;

const undeclareCommand = {
    far: true,
    inputs: [port],
    on: onMachine,
    plans: true,
    refuses: ['ports.not-a-port', 'ports.not-declared', 'ports.unreadable'],
} as const;

const httpsCommand = {
    far: true,
    inputs: [{ among: schemes, as: asArgument, name: 'state', required: true }],
    on: onMachine,
    plans: true,
    refuses: [
        'ports.unknown-scheme',
        'ports.no-tailscale',
        'ports.still-shared',
        'ports.refused',
        'ports.unreadable',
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
                refuses: ['ports.unreadable'],
            },
            declaration: list,
            run: async (context, machine, input) => await used.list(context, machine, input),
        }),
        defineCall({
            command: shareCommand,
            declaration: share,
            run: async (context, machine, input) => await used.share(context, machine, input),
        }),
        defineCall({
            command: unshareCommand,
            declaration: unshare,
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
            run: async (context, machine, input) => await used.https(context, machine, input),
        }),
    ];
}

// value: the ports of a machine: what listens on it, and a share of a port beyond it, to its private network or to the
// internet through Tailscale on that machine; ported from `extensions/ports/extension.go`, written against
// `@spwn/core/extension` alone.
export function ports(): Extension {
    const used = new Ports();
    return defineExtension({
        calls: calls(used),
        grants: [runOnMachine],
        histories: [
            {
                description:
                    'The ports of the machine Spwn shares and was told of, and the entries of the private network it owes a removal, its last word alone.',
                keeps: 1,
                name: kept,
            },
        ],
        jobs: [
            {
                name: 'tailnet',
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
