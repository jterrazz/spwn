import { badge, document, named, ok, plain, strict, table, text, warn } from '@spwn/core/extension';
import type { Badge, Document } from '@spwn/core/extension';

import {
    answers,
    everywhere,
    keptUp,
    servers as listed,
    never,
    silent,
    stopped,
    unasked,
    unreached,
} from '../../contract/servers.ts';

// value: what a row says of a server's health, by what its check answered.
const health: ReadonlyMap<string, Badge> = new Map([
    [answers, badge({ text: 'Healthy', tone: ok })],
    [silent, badge({ text: 'Check silent', tone: warn })],
    [unreached, badge({ text: 'Not reached', tone: warn })],
]);

const words: ReadonlyMap<string, string> = new Map([
    [everywhere, 'no: turn it on for this machine alone'],
    [never, 'no: this Mac is not started by Spwn'],
    [stopped, 'no: you stopped it'],
    [unasked, 'from its next start'],
]);

// value: whether a server is kept running, in a few words, and while it is down why, with the hour of the next try.
function keptAs(server: {
    readonly kept: string;
    readonly next: string;
    readonly runs: boolean;
    readonly why: string;
}): string {
    const { kept, next, runs, why } = server;
    if (kept !== keptUp) {
        return words.get(kept) ?? kept;
    }
    if (runs) {
        return 'yes';
    }
    const again = next === '' ? '' : `Next try at ${hourOf(new Date(next))}`;
    return [why, again].filter((said) => said !== '').join('. ') || 'starting';
}

function hourOf(at: Date): string {
    return `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
}

// invariant: the presenter is pure: it folds what `servers.list` answered into one table of the machine, as it
// answered it, and offers no act: a server is made and unmade from the command line, which asks its question.
export function servers(answer: string): Document {
    const read = strict(answer, listed);
    return document({
        blocks: [
            table({
                columns: ['Machine', 'Check', 'Answers', 'Health', 'Kept running'],
                none: 'This machine is not marked as a server.',
                rows: read.servers.map((server) => [
                    named({ label: server.machine, mark: 'server' }),
                    text({ quiet: true, text: server.check === '' ? 'none set' : server.check }),
                    text({ quiet: true, text: server.up ? 'yes' : 'no' }),
                    health.get(server.health) ?? badge({ text: 'No check', tone: plain }),
                    text({ quiet: true, text: keptAs(server) }),
                ]),
                title: 'Servers',
            }),
        ],
        says: 'Whether this machine is a server, and whether it answers',
    });
}
