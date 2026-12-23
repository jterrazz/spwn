import type { Serving } from '../../../../application/fleet/exposed.ts';
import { UNSERVED } from '../../../../application/fleet/read.ts';
import type { Served } from '../../../../application/fleet/read.ts';
import { hm } from '../../../../application/fleet/said.ts';
import { boolOf, everyOf, listOf, textOf } from './asked.ts';

// value: what a server's check answered, in a sentence, by the word servers.list says
// value: (extensions/servers/contract/servers.ts).
const HEALTH: Readonly<Record<string, string>> = {
    answers: 'its check answers',
    silent: 'its check is silent',
    unreached: 'it does not answer',
    unset: 'no check is set',
};

type Keeps = { readonly says: string; readonly tone: 'off' | 'ok' | 'warn' };

// value: how a server is kept running, in a sentence, by the word servers.list says, the same whether it runs or not.
const KEEPS: Readonly<Record<string, Keeps>> = {
    everywhere: {
        says: 'Not kept running: it is a server by a choice made for every machine. Make this one a server by itself.',
        tone: 'off',
    },
    never: { says: 'Not kept running: Spwn never starts this Mac.', tone: 'off' },
    stopped: { says: 'You stopped it, so Spwn leaves it stopped until you start it.', tone: 'off' },
    unapproved: {
        says: 'Not kept running: its Machinefile asks for it, and you have not approved it here. Run `spwn servers enable` to approve it.',
        tone: 'off',
    },
    unasked: { says: 'Kept running from the next time you start it.', tone: 'off' },
};

// invariant: a server that should run and does not says why, and when it is tried next; a reason that is a whole
// invariant: sentence already says when.
function keepsOf(one: unknown): Served<Keeps> {
    const [kept, runs] = [textOf(one, 'kept'), boolOf(one, 'runs')];
    if (kept === 'stopped' && runs === true) {
        return {
            says: 'It still runs, and Spwn will not start it again once it stops.',
            tone: 'warn',
        };
    }
    if (kept !== 'kept') {
        return KEEPS[kept ?? ''] ?? UNSERVED;
    }
    if (runs === true) {
        return { says: 'Spwn starts it again when it stops by itself.', tone: 'ok' };
    }
    const [why, next] = [textOf(one, 'why') ?? '', Date.parse(textOf(one, 'next') ?? '')];
    if (why.endsWith('.')) {
        return { says: why, tone: 'warn' };
    }
    const said = why === '' ? 'It is stopped' : `${why.charAt(0).toUpperCase()}${why.slice(1)}`;
    const then = Number.isNaN(next) ? 'Spwn looks again every minute' : `Next try at ${hm(next)}`;
    return { says: `${said}. ${then}.`, tone: 'warn' };
}

// invariant: servers.list answers the machine it is asked of when it is a server, and nothing else: an empty list is
// invariant: a machine that is no server. Its uptime and how long it takes to answer are kept by no call, and its
// invariant: check was asked when the call was.
export function servingOf(answer: unknown, at: number): Serving | undefined {
    const rows = everyOf(listOf(answer, 'servers'), (one) => {
        const health = HEALTH[textOf(one, 'health') ?? ''];
        return health === undefined || boolOf(one, 'server') !== true
            ? undefined
            : { health, keeps: keepsOf(one) };
    });
    if (rows === undefined) {
        return undefined;
    }
    const [row] = rows;
    return {
        answersIn: UNSERVED,
        checked: at,
        health: row?.health ?? HEALTH.unset ?? '',
        keeps: row?.keeps ?? UNSERVED,
        server: row !== undefined,
        uptime: UNSERVED,
    };
}
