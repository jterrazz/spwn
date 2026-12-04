import {
    asOption,
    defineCall,
    defineExtension,
    freeGrammar,
    listing as tabled,
    machineSpace,
    onMachine,
    runOnMachine,
    serverIcon,
    takesText,
} from '@spwn/core/extension';
import type { Extension } from '@spwn/core/extension';

import { disable, enable, list } from './contract/servers.ts';
import {
    checks,
    disable as disabling,
    enable as enabling,
    list as listing,
} from './internal/application/servers.ts';
import { servers as drawn } from './internal/application/page.ts';

export function servers(): Extension {
    return defineExtension({
        calls: [
            defineCall({
                command: { bare: true, far: true, on: onMachine, refuses: [] },
                declaration: list,
                run: listing,
            }),
            defineCall({
                command: {
                    far: true,
                    inputs: [
                        { as: asOption, grammar: freeGrammar, name: 'check', takes: takesText },
                    ],
                    names: true,
                    on: onMachine,
                    plans: true,
                    question: {
                        detail: 'Spwn starts it with its Mac, watches its health, and asks before anything stops it.',
                        loses: 'Nothing: what the machine exposes widens, and `servers disable` takes it back.',
                        title: 'Make this machine a server?',
                    },
                    refuses: ['servers.bad-check', 'servers.declared'],
                },
                declaration: enable,
                run: enabling,
            }),
            defineCall({
                command: {
                    confirms: true,
                    far: true,
                    on: onMachine,
                    plans: true,
                    question: {
                        detail: 'The machine keeps running and nothing is deleted; Spwn no longer starts it with its Mac nor watches its health.',
                        loses: 'Being started again and watched; its check is kept for the next enable.',
                        title: 'Disable this server?',
                    },
                    refuses: ['servers.not-a-server', 'servers.declared'],
                },
                declaration: disable,
                run: disabling,
            }),
        ],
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
                order: 7,
                pattern: tabled,
                title: 'Servers',
            },
        ],
        space: machineSpace,
        summary:
            'Make a machine a server: one that is kept, reached from outside and brought back when it stops.',
    });
}
