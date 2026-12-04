import { badge, document, named, ok, plain, strict, table, text, warn } from '@spwn/core/extension';
import type { Badge, Document } from '@spwn/core/extension';

import { answers, servers as listed, silent, unreached } from '../../contract/servers.ts';

// value: what a row says of a server's health, by what its check answered.
const health: ReadonlyMap<string, Badge> = new Map([
    [answers, badge({ text: 'Healthy', tone: ok })],
    [silent, badge({ text: 'Check silent', tone: warn })],
    [unreached, badge({ text: 'Not reached', tone: warn })],
]);

// invariant: the presenter is pure: it folds what `servers.list` answered into one table of the machine, as it
// answered it, and offers no act: a server is made and unmade from the command line, which asks its question.
export function servers(answer: string): Document {
    const read = strict(answer, listed);
    return document({
        blocks: [
            table({
                columns: ['Machine', 'Check', 'Answers', 'Health'],
                none: 'This machine is no server: Spwn neither starts it with its Mac nor watches it.',
                rows: read.servers.map((server) => [
                    named({ label: server.machine, mark: 'server' }),
                    text({ quiet: true, text: server.check === '' ? 'none set' : server.check }),
                    text({ quiet: true, text: server.up ? 'yes' : 'no' }),
                    health.get(server.health) ?? badge({ text: 'No check', tone: plain }),
                ]),
                title: 'Servers',
            }),
        ],
        says: 'Whether this machine is a server, and whether it answers',
    });
}
