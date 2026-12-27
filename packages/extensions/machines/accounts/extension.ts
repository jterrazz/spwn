import {
    asArgument,
    asOption,
    asSwitch,
    defineCall,
    defineExtension,
    defineKey,
    keyIcon,
    listing,
    machineSpace,
    nameGrammar,
    onMachine,
    runOnMachine,
    takesText,
    wire,
} from '@spwn/core/extension';
import type { Call, Extension, Input, Key } from '@spwn/core/extension';

import { providersOf } from './contract/provider.ts';
import { list, signIn, signOut } from './contract/signins.ts';
import { Asked } from './internal/application/asked.ts';
import {
    expired,
    list as listed,
    plan,
    signIn as signingIn,
} from './internal/application/signins.ts';
import { signingOut as foretold, signOut as signingOut } from './internal/application/signouts.ts';
import { signIns } from './internal/domain/page.ts';
import claude from './store/sign-in/claude.yaml' with { type: 'text' };
import gh from './store/sign-in/gh.yaml' with { type: 'text' };
import npm from './store/sign-in/npm.yaml' with { type: 'text' };

// value: the entries the extension ships under `store/sign-in/`, each file by its name there.
const shipped: ReadonlyMap<string, Uint8Array> = new Map([
    ['claude.yaml', new TextEncoder().encode(claude)],
    ['gh.yaml', new TextEncoder().encode(gh)],
    ['npm.yaml', new TextEncoder().encode(npm)],
]);

const service: Input = {
    as: asArgument,
    grammar: nameGrammar,
    name: 'service',
    required: true,
    takes: takesText,
};

function listCall(asked: Asked): Call {
    return defineCall({
        command: {
            bare: true,
            far: true,
            inputs: [{ as: asOption, grammar: nameGrammar, name: 'service', takes: takesText }],
            on: onMachine,
            refuses: [
                'accounts.no-provider',
                'accounts.machine-off',
                'accounts.machine-unmade',
                'accounts.machine-failed',
            ],
        },
        declaration: list,
        run: async (context, machine, input) => await listed(context, machine, input, asked),
    });
}

function signInCall(asked: Asked): Call {
    return defineCall({
        command: {
            inputs: [service, { as: asSwitch, name: 'attended' }],
            on: onMachine,
            plans: true,
            refuses: [
                'accounts.no-provider',
                'accounts.already-signed-in',
                'accounts.needs-terminal',
                'accounts.code-expired',
                'accounts.page-refused',
                'accounts.not-ended',
                'accounts.cancelled',
                'accounts.words-unknown',
                'accounts.sign-in-failed',
                'accounts.machine-ended',
                'accounts.machine-off',
                'accounts.machine-unmade',
                'accounts.machine-failed',
            ],
            terminal: true,
        },
        declaration: signIn,
        run: async (context, machine, input) => {
            asked.again(machine, input.service);
            try {
                return await signingIn(context, machine, input);
            } finally {
                asked.again(machine, input.service);
            }
        },
    });
}

function signOutCall(asked: Asked): Call {
    return defineCall({
        command: {
            confirms: true,
            inputs: [service],
            on: onMachine,
            plans: true,
            question: {
                detail: 'The machine is signed out of the service, by the sign-out the service gives.',
                loses: 'The sign-in on the machine, until it is signed in again.',
                title: 'Sign out of this service?',
            },
            refuses: [
                'accounts.no-provider',
                'accounts.not-signed-in',
                'accounts.machine-off',
                'accounts.machine-unmade',
                'accounts.machine-failed',
            ],
        },
        declaration: signOut,
        plan: foretold,
        run: async (context, machine, input) => {
            asked.again(machine, input.service);
            try {
                return await signingOut(context, machine, input);
            } finally {
                asked.again(machine, input.service);
            }
        },
    });
}

// value: the key `signins` of a Machinefile: the providers a machine should be signed in to, by name.
function signinsKey(): Key {
    return defineKey({ name: 'signins', plan, wanted: wire.list(wire.text()) });
}

export function accounts(): Extension {
    const asked = new Asked();
    return defineExtension({
        calls: [listCall(asked), signInCall(asked), signOutCall(asked)],
        checks: [
            {
                // value: what is held of each provider says when its service is asked again, so a reading in between
                // costs nothing of the network.
                fresh: {
                    after: [list.name, 'machines.*', 'machinefile.*', 'plugins.*'],
                    most: 240,
                },
                name: 'expired',
                read: async (context, machine) => await expired(context, machine, asked),
                settledBy: [signIn.name, signOut.name],
            },
        ],
        grants: [runOnMachine],
        keys: [signinsKey()],
        kinds: [providersOf(shipped)],
        name: 'accounts',
        pages: [
            {
                acts: [signIn.name, signOut.name],
                answers: list.name,
                blocks: signIns,
                icon: keyIcon,
                id: 'sign-ins',
                order: 4,
                pattern: listing,
                title: 'Accounts',
            },
        ],
        space: machineSpace,
        summary: 'Sign a machine in to the services its tools need.',
    });
}
