import {
    badge,
    document,
    instant,
    named,
    ok,
    plain,
    program,
    strict,
    table,
    text,
    warn,
} from '@spwn/core/extension';
import type { Badge, Document } from '@spwn/core/extension';

import {
    answers,
    keptUp,
    servers as listed,
    never,
    noCurl,
    noNc,
    silent,
    stopped,
    unapproved,
    unasked,
    unreached,
    unread,
} from '../../contract/servers.ts';

// value: what a row says of a server's health, by what its check answered.
const health: ReadonlyMap<string, Badge> = new Map([
    [answers, badge({ text: 'Healthy', tone: ok })],
    [silent, badge({ text: 'Check silent', tone: warn })],
    [noCurl, badge({ text: 'No curl', tone: warn })],
    [noNc, badge({ text: 'No nc', tone: warn })],
    [unreached, badge({ text: 'Not reached', tone: warn })],
    [unread, badge({ text: 'Not read', tone: warn })],
]);

const words: ReadonlyMap<string, string> = new Map([
    [never, 'no: this Mac is not started by Spwn'],
    [stopped, 'no: you stopped it'],
    [unapproved, `no: nobody approved it, run \`${program} servers enable\``],
    [unasked, 'from its next start'],
]);

// value: whether a server is kept running, in a few words, and while it is down why.
function keptAs(server: {
    readonly kept: string;
    readonly runs: boolean;
    readonly why: string;
}): string {
    const { kept, runs, why } = server;
    if (kept !== keptUp) {
        return words.get(kept) ?? kept;
    }
    return runs ? 'yes' : why || 'starting';
}

// invariant: the presenter is pure: it folds what `servers.list` answered into one table of the machine, as it
// answered it, and offers no act: a server is made and unmade from the command line, which asks its question.
export function servers(answer: string): Document {
    const read = strict(answer, listed);
    return document({
        blocks: [
            table({
                columns: ['Machine', 'Check', 'Answers', 'Health', 'Kept running', 'Next try'],
                none: 'This machine is not marked as a server.',
                rows: read.servers.map((server) => [
                    named({ label: server.machine, mark: 'server' }),
                    text({ quiet: true, text: server.check === '' ? 'none set' : server.check }),
                    text({ quiet: true, text: server.up ? 'yes' : 'no' }),
                    health.get(server.health) ?? badge({ text: 'No check', tone: plain }),
                    text({ quiet: true, text: keptAs(server) }),
                    server.next === '' ? text({ quiet: true }) : instant({ at: server.next }),
                ]),
                title: 'Servers',
            }),
        ],
        says: 'Whether this machine is a server, and whether it answers',
    });
}
