import {
    asOption,
    asSwitch,
    defineCall,
    defineExtension,
    freeGrammar,
    keepRunning,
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
    joined,
    list as listing,
} from './internal/application/servers.ts';
import { silences, unanswered, watch, watched } from './internal/application/watched.ts';

function calls(): readonly Call[] {
    return [
        defineCall({
            command: { bare: true, far: true, on: onMachine, refuses: [] },
            declaration: list,
            joins: joined,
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
                    detail: 'While Spwn is open, it starts this machine when Spwn opens and when it stops by itself, and asks its check every minute. To leave it stopped, press Stop in Spwn: a shutdown from inside the machine counts as stopping by itself.',
                    loses: 'Nothing: `spwn servers disable` takes the mark back. The mark does not keep the machine: a stopped throwaway can still be deleted, until `spwn machines keep` keeps it.',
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
                inputs: [{ as: asSwitch, name: 'by-file' }],
                on: onMachine,
                plans: true,
                question: {
                    detail: 'The machine keeps running and nothing is deleted; Spwn no longer starts it when it stops, whatever its Machinefile says.',
                    loses: 'Your yes to keep it running, and its mark as a server unless its Machinefile marks it; its check is kept for the next enable.',
                    title: 'Disable this server?',
                },
                refuses: ['servers.not-a-server', 'servers.not-by-file'],
            },
            declaration: disable,
            run: disabling,
        }),
    ];
}

export function servers(): Extension {
    return defineExtension({
        calls: calls(),
        // value: judged from what the job last heard, in the memory, so it costs nothing to read.
        checks: [{ fresh: { after: [], most: 0 }, name: 'server', read: unanswered }],
        grants: [runOnMachine, keepRunning],
        histories: [
            {
                description: 'The check Spwn asks of the server, its last word alone.',
                keeps: 1,
                name: checks,
            },
            {
                description: 'What the last checks of the server answered, the newest last.',
                keeps: silences,
                name: watched,
            },
        ],
        jobs: [
            {
                every: 60,
                name: 'check',
                run: watch,
                why: 'the owner is told when the server of a machine stops answering',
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
        summary: 'Keep a machine running as a server, and check that it answers.',
    });
}
