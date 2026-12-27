import type { Serving } from '../../../../application/fleet/exposed.ts';
import { isUnserved, UNSERVED } from '../../../../application/fleet/read.ts';
import type { Served } from '../../../../application/fleet/read.ts';
import { hm } from '../../../../application/fleet/said.ts';
import { boolOf, everyOf, listOf, textOf } from './asked.ts';

type Health = Pick<Serving, 'health' | 'tone'>;

const UNSET: Health = { health: 'no check is set', tone: 'off' };

// value: what a server's check answered, in a sentence and its tone, by the word servers.list says
// value: (packages/extensions/machines/servers/contract/servers.ts).
const HEALTH: Readonly<Record<string, Health>> = {
    answers: { health: 'its check answers', tone: 'ok' },
    silent: { health: 'its check does not answer', tone: 'warn' },
    unreached: { health: 'it does not answer', tone: 'warn' },
    unset: UNSET,
};

type Keeps = Exclude<Serving['keeps'], typeof UNSERVED>;

// value: how a server is kept running, in a sentence, by the word servers.list says, and whether that holds both while it runs and while it does not.
const KEEPS: Readonly<Record<string, Keeps>> = {
    never: { either: true, says: 'Not kept running: Spwn never starts this Mac.', tone: 'off' },
    stopped: { says: 'You stopped it, so Spwn leaves it stopped until you start it.', tone: 'off' },
    unapproved: {
        either: true,
        says: 'Not kept running until you approve it.',
        tone: 'off',
        waits: true,
    },
    unasked: {
        either: true,
        says: 'Kept running from the next time you start it.',
        tone: 'off',
    },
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

function runsOf(one: unknown): Pick<Serving, 'runs'> {
    const runs = boolOf(one, 'runs');
    return runs === undefined ? {} : { runs };
}

// value: the words of a server whose owner said yes to keep it running.
const GIVEN: ReadonlySet<string> = new Set(['kept', 'stopped', 'unasked']);

function keptOf(one: unknown): Served<Keeps> {
    const keeps = keepsOf(one);
    return isUnserved(keeps) || !GIVEN.has(textOf(one, 'kept') ?? '')
        ? keeps
        : { ...keeps, given: true };
}

// invariant: servers.list answers the machine it is asked of when it is a server, and nothing else: an empty list is
// invariant: a machine that is no server. Its check was asked when the call was.
export function servingOf(answer: unknown, at: number): Serving | undefined {
    const rows = everyOf(listOf(answer, 'servers'), (one) => {
        const health = HEALTH[textOf(one, 'health') ?? ''];
        return health === undefined || boolOf(one, 'server') !== true
            ? undefined
            : { ...health, keeps: keptOf(one), ...runsOf(one) };
    });
    if (rows === undefined) {
        return undefined;
    }
    const [row] = rows;
    return {
        keeps: UNSERVED,
        ...UNSET,
        ...row,
        checked: at,
        server: row !== undefined,
    };
}
