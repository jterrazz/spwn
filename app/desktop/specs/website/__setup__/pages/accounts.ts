import type { Asked, Block, Cell, PageDocument } from '@spwn/core/extension/display';

import {
    badge,
    call,
    marked,
    plain,
    pressed,
    quiet,
} from '../../../../src/infrastructure/outbound/demo/cells.ts';
import { counted, machine, scope, scoped, shows } from './scoped.ts';

// value: the sign-ins of the accepted Accounts page: the service, the machine and its cell, then the rest of its row.
const SIGN_INS: readonly {
    readonly cells: readonly Cell[];
    readonly on: string;
    readonly service: string;
}[] = [
    {
        cells: [
            quiet('repo · read:org'),
            quiet('31 days ago'),
            badge('warn', 'Needs you'),
            pressed(
                call('Sign in again', 'accounts.sign-in', {
                    arguments: { service: 'github' },
                    target: 'linux-dev',
                    weight: 'primary',
                }),
            ),
        ],
        on: 'linux-dev',
        service: 'GitHub',
    },
    {
        cells: [
            quiet('repo · workflow'),
            quiet('4 days ago'),
            badge('ok', 'Signed in'),
            pressed(
                call('Sign out', 'accounts.sign-out', {
                    arguments: { service: 'github' },
                    asks: { kind: 'yes' },
                    target: 'This Mac',
                }),
            ),
        ],
        on: 'This Mac',
        service: 'GitHub',
    },
    {
        cells: [
            quiet('subscription'),
            quiet('12 days ago'),
            badge('ok', 'Signed in'),
            pressed(
                call('Sign out', 'accounts.sign-out', {
                    arguments: { service: 'claude' },
                    asks: { kind: 'yes' },
                    target: 'linux-dev',
                }),
            ),
        ],
        on: 'linux-dev',
        service: 'Claude',
    },
    {
        cells: [
            quiet('none'),
            quiet('never'),
            badge('plain', 'Signed out'),
            pressed(
                call('Sign in', 'accounts.sign-in', {
                    arguments: { service: 'npm' },
                    target: 'macos-dev',
                }),
            ),
        ],
        on: 'macos-dev',
        service: 'npm',
    },
];

// value: what the accepted Accounts page says above the rest while linux-dev is shown: its GitHub sign-in lapsed.
const LAPSED: Block = {
    action: call('Sign in again', 'accounts.sign-in', {
        arguments: { service: 'github' },
        target: 'linux-dev',
        weight: 'primary',
    }),
    detail: 'It signed itself in 31 days ago. Sign in again from here: the link and the code come to this window.',
    kind: 'notice',
    title: 'linux-dev is signed out of GitHub',
    tone: 'warn',
};

// value: the vault of this Mac on the accepted Accounts page: each secret by its name and its grants, never a value.
const VAULT: Block = {
    aside: { kind: 'text', quiet: true, text: "this Mac's · a name and its grants, never a value" },
    columns: ['Secret', 'Kind', 'Granted to', 'Added', ''],
    kind: 'table',
    none: 'The vault of this Mac keeps no secret.',
    rows: [
        [
            plain('Apple developer key'),
            quiet('key'),
            machine('macos-dev'),
            quiet('3 days ago'),
            pressed(
                call('Revoke', 'vault.revoke', {
                    arguments: { from: 'macos-dev' },
                    asks: { kind: 'yes' },
                    target: 'Apple developer key',
                }),
            ),
        ],
        [
            plain('Registry token'),
            quiet('token'),
            quiet('no machine'),
            quiet('12 days ago'),
            pressed(
                call('Grant', 'vault.grant', {
                    arguments: { secret: 'Registry token' },
                    asks: { input: 'to', kind: 'name' },
                }),
            ),
        ],
    ],
    title: 'Vault',
};

/** The page of Accounts: who is signed in on each machine shown, and what the vault of this Mac granted. */
export function accounts(asked: Asked): PageDocument {
    const picked = scoped(asked);
    const rows = SIGN_INS.filter((row) => shows(row.on, picked));
    const machines = new Set(rows.map((row) => row.on)).size;
    return {
        actions: [
            call('Add a secret', 'vault.add', {
                asks: { input: 'name', kind: 'name' },
                weight: 'primary',
            }),
        ],
        blocks: [
            ...(shows('linux-dev', picked) ? [LAPSED] : []),
            {
                aside: {
                    kind: 'text',
                    quiet: true,
                    text: `${rows.length} on ${counted(machines, 'machine', 'machines')}`,
                },
                columns: ['Service', 'Machine', 'Scopes', 'Signed in', 'State', ''],
                kind: 'table',
                none: 'Nothing on this machine is signed in to a service.',
                rows: rows.map((row) => [
                    marked('key', row.service),
                    machine(row.on),
                    ...row.cells,
                ]),
                title: 'Sign-ins',
            },
            VAULT,
        ],
        says: 'Who is signed in on each machine, and what the vault granted',
        scope: scope(picked),
    };
}
