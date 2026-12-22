import {
    asOption,
    defineCall,
    defineExtension,
    freeGrammar,
    machineSpace,
    onMachine,
    runOnMachine,
    serverIcon,
    listing as tabled,
    takesText,
} from '@spwn/core/extension';
import type { Call, Extension } from '@spwn/core/extension';

import { disable, enable, list } from './contract/servers.ts';
import { servers as drawn } from './internal/application/page.ts';
import {
    checks,
    disable as disabling,
    enable as enabling,
    enabling as foretold,
    list as listing,
} from './internal/application/servers.ts';

function calls(): readonly Call[] {
    return [
        defineCall({
            command: { bare: true, far: true, on: onMachine, refuses: [] },
            declaration: list,
            run: listing,
        }),
        defineCall({
            command: {
                far: true,
                inputs: [{ as: asOption, grammar: freeGrammar, name: 'check', takes: takesText }],
                names: true,
                on: onMachine,
                plans: true,
                question: {
                    detail: 'Spwn marks it, and asks its check each time its servers are listed. It neither starts it, brings it back nor protects it from a stop.',
                    loses: 'Nothing: `servers disable` takes the mark back. The mark does not keep the machine: a stopped throwaway can still be deleted, until `machines keep` keeps it.',
                    title: 'Make this machine a server?',
                },
                refuses: ['servers.bad-check', 'servers.declared'],
            },
            declaration: enable,
            plan: foretold,
            run: enabling,
        }),
        defineCall({
            command: {
                confirms: true,
                far: true,
                on: onMachine,
                plans: true,
                question: {
                    detail: 'The machine keeps running and nothing is deleted; its check is no longer asked.',
                    loses: 'Its mark as a server; its check is kept for the next enable.',
                    title: 'Disable this server?',
                },
                refuses: ['servers.not-a-server', 'servers.declared'],
            },
            declaration: disable,
            run: disabling,
        }),
    ];
}

export function servers(): Extension {
    return defineExtension({
        calls: calls(),
        grants: [runOnMachine],
        histories: [
            {
                description: 'The check Spwn asks of the server, its last word alone.',
                keeps: 1,
                name: checks,
            },
        ],
        name: 'servers',
        opt: true,
        pages: [
            {
                answers: list.name,
                blocks: drawn,
                icon: serverIcon,
                id: 'servers',
                order: 8,
                pattern: tabled,
                title: 'Servers',
            },
        ],
        space: machineSpace,
        summary:
            'Mark a machine as a server, and check that it answers each time its servers are listed.',
    });
}
