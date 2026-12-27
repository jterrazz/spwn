import {
    ask,
    asks,
    asksNothing,
    bad,
    badge,
    document,
    ok,
    plain,
    pressed,
    strict,
    table,
    text,
    warn,
} from '@spwn/core/extension';
import type { Badge, Cell, Document } from '@spwn/core/extension';

import { portsDocument } from '../../../contract/answered.ts';
import { audience, needsYou, share } from '../../../contract/ports.ts';

// value: what each audience is called on the page, and its tone: the wider, the louder.
const audiences: Readonly<Record<string, Badge>> = {
    [audience.local]: badge({ text: 'This machine only', tone: plain }),
    [audience.private]: badge({ text: 'Private', tone: ok }),
    [audience.public]: badge({ text: 'Public', tone: warn }),
};

// value: who reaches a port that listens, neither shared nor declared, and its tone: one the network around reaches
// needs its owner.
const listeners: Readonly<Record<string, Badge>> = {
    [audience.local]: badge({ text: 'This machine only', tone: plain }),
    [audience.private]: badge({ text: 'Private', tone: ok }),
    [needsYou]: badge({ text: 'Needs you', tone: bad }),
};

function said(of: Readonly<Record<string, Badge>>, word: string): Badge {
    return of[word] ?? badge({ text: '', tone: plain });
}

// value: the machine that serves a port for this one, said after its link; nothing when it serves it itself.
function by(through: string | undefined): string {
    return through === undefined ? '' : ` · through ${through}`;
}

// invariant: the presenter is pure: it folds what `ports.list` answered into the Ports page of one machine, one row a
// port: each share with who reaches it, its link and the Mac that serves it for a guest, each port declared public with its route, each entry the
// private network did not take back yet, said public or private as it is still reached, and each other port that
// listens with who reaches it and where it listens. It asks for nothing. Each port that listens, neither shared nor
// declared, carries a Share that asks nothing and names its machine and its port: the share takes the private
// network, the audience a share that names none takes, which asks no word, and no button widens a port to the
// internet.
export function ports(answer: string): Document {
    const answered = strict(answer, portsDocument);
    const rows: (readonly Cell[])[] = [
        ...answered.shares.map((one) => [
            text({ text: String(one.port) }),
            said(audiences, one.to),
            text({ quiet: true, text: `${one.link}${by(one.through)}` }),
            text(),
        ]),
        ...answered.declared.map((one) => [
            text({ text: String(one.port) }),
            badge({ text: 'Public · declared', tone: warn }),
            text({ quiet: true, text: `${one.via} ${one.url ?? ''}` }),
            text(),
        ]),
        ...answered.owed.map((one) => [
            text({ text: String(one.port) }),
            badge({ text: `${said(audiences, one.to).text} · still served`, tone: warn }),
            text({
                quiet: true,
                text: `taken back at the next beat, on ${String(one.served)}${by(one.through)}`,
            }),
            text(),
        ]),
        ...answered.listening.map((one) => [
            text({ text: String(one.port) }),
            said(listeners, one.reach),
            text({
                quiet: true,
                text: `${one.program === undefined ? '' : `${one.program} · `}listens on ${one.on.map((address) => (address === '*' ? 'every interface' : address)).join(', ')}`,
            }),
            pressed({
                action: ask({
                    arguments: { machine: answered.machine, port: String(one.port) },
                    asks: asks({ kind: asksNothing }),
                    call: share.name,
                    label: 'Share',
                    weight: 'plain',
                }),
            }),
        ]),
    ];
    return document({
        blocks: [
            table({
                columns: ['Port', 'Reached by', 'Link', ''],
                none: 'Nothing is shared.',
                rows,
            }),
        ],
        says: 'Who can reach each port that listens, Spwn shares or was told of. A share reaches the private network unless it names another audience.',
    });
}
