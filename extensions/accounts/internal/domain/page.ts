import {
    ask,
    asks,
    asksNothing,
    asksYes,
    badge,
    document,
    named,
    notice,
    ok,
    plain,
    pressed,
    strict,
    table,
    text,
    warn,
} from '@spwn/core/extension';
import type { Badge, Block, Cell, Document } from '@spwn/core/extension';

import { signIns as answered, signIn, signOut } from '../../contract/signins.ts';

type Shown = {
    readonly badge: Badge;
    readonly label: string;
    readonly call: string;
    readonly weight: string;
    readonly asks: string;
};

// value: what each state of a sign-in reads on the page: its badge, and the call its row offers, if any.
const states: Readonly<Record<string, Shown>> = {
    'signed-in': {
        asks: asksYes,
        badge: badge({ text: 'Signed in', tone: ok }),
        call: signOut.name,
        label: 'Sign out',
        weight: 'plain',
    },
    expired: {
        asks: asksNothing,
        badge: badge({ text: 'Needs you', tone: warn }),
        call: signIn.name,
        label: 'Sign in again',
        weight: 'primary',
    },
    'signed-out': {
        asks: asksNothing,
        badge: badge({ text: 'Signed out', tone: plain }),
        call: signIn.name,
        label: 'Sign in',
        weight: 'plain',
    },
    unread: {
        asks: '',
        badge: badge({ text: 'Not read', tone: plain }),
        call: '',
        label: '',
        weight: '',
    },
};

// value: the state of a sign-in whose program is not on the machine: nothing went wrong, there is nothing to read.
const missing = badge({ text: 'Not installed', tone: plain });

// value: what a sign-in's row says where nothing was read: the provider's program is never asked for its scopes or
// for when it signed in, so the page says so rather than a word it was not given.
const unread = 'not read';

// value: the mark the core draws every machine with: a machine's record names neither its kind nor whether it runs
// inside another, so its row says neither.
const machine = 'machine';

// invariant: the presenter is pure: it folds what `accounts.list` answered into the Sign-ins table of the Accounts
// page, one row per sign-in the machine is offered, in the order they were answered, and a notice above it for each
// sign-in that no longer works. It says who is signed in, where, and whether the sign-in still works: never a scope,
// a moment or anything else the answer did not give.
export function signIns(answer: string): Document {
    const offered = strict(answer, answered);
    const blocks: Block[] = [];
    const rows = offered.signins.map((account): readonly Cell[] => {
        const state = states[account.state];
        if (state === undefined) {
            throw new Error(
                `the sign-in to ${account.label} is in the state ${JSON.stringify(account.state)}, which no row says`,
            );
        }
        let act: Cell = text({ quiet: true, text: unread });
        if (state.call !== '') {
            const action = ask({
                arguments: { service: account.provider },
                asks: asks({ kind: state.asks }),
                call: state.call,
                label: state.label,
                target: offered.machine,
                weight: state.weight,
            });
            act = pressed({ action });
            if (account.state === 'expired') {
                blocks.push(
                    notice({
                        action,
                        detail: 'Its sign-in no longer works. Sign in again from here.',
                        title: `${offered.machine} is signed out of ${account.label}`,
                        tone: warn,
                    }),
                );
            }
        }
        return [
            named({ label: account.label, mark: 'key' }),
            named({ label: offered.machine, mark: machine }),
            text({ quiet: true, text: unread }),
            text({ quiet: true, text: unread }),
            account.absent === true ? missing : state.badge,
            act,
        ];
    });
    const aside = text({ quiet: true, text: `${String(rows.length)} on 1 machine` });
    return document({
        blocks: [
            ...blocks,
            table({
                aside,
                columns: ['Service', 'Machine', 'Scopes', 'Signed in', 'State', ''],
                none: 'Nothing on this machine is signed in to a service.',
                rows,
                title: 'Sign-ins',
            }),
        ],
        says: 'Who is signed in on each machine, and what the vault granted',
    });
}
