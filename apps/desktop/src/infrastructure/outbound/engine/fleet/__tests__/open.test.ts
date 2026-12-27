import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

import { UNSERVED } from '../../../../../application/fleet/read.ts';
import { heard, last, line } from './bench.ts';
import { EXPOSING } from './exposing.ts';
import { told } from './told.ts';

// value: what the window reads of an answer of `ports.list`.
function networkIn(answer: object) {
    const { engine, fleet } = told();
    const reads = heard(fleet.network('m1'));
    engine.of('ports.list')[0]?.tell(line({ answer }));
    const read = last(reads);
    return read?.kind === 'read' ? read.value : read?.kind;
}

// value: the fields of `ports.list`, as its contract writes them.
function fieldsOfPorts(): readonly string[] {
    const contract = readFileSync(
        new URL(
            '../../../../../../../../packages/extensions/machines/ports/contract/answered.ts',
            import.meta.url,
        ),
        'utf8',
    );
    const body = /export type Ports = \{(?<body>[^}]*)\}/u.exec(contract)?.groups?.body ?? '';
    return [...body.matchAll(/readonly (?<name>\w+)\??:/gu)].map((one) => one.groups?.name ?? '');
}

describe('open', () => {
    test('the answer the Ports tab is drawn from has every field of the contract, so one it gains must be drawn', () => {
        // Given - the fields the contract writes
        const fields = fieldsOfPorts();

        // Then - the answer has each, and no other
        expect(Object.keys(EXPOSING).toSorted()).toStrictEqual(fields.toSorted());
    });

    test('a port declared public is read as open, by what opened it, though it is not among those that listen', () => {
        // Given - the four ways a port may have been declared open, one this window does not know
        const declared = [
            { port: 3000, url: 'https://app.example.com/', via: 'cloudflare-tunnel' },
            { port: 443, via: 'tailscale-funnel' },
            { port: 8000, via: 'lan' },
            { port: 9000, via: 'a-new-way' },
        ];

        // When - the engine answers them, and nothing listens
        const read = networkIn({ declared, listening: [], shares: [] });

        // Then - each is open, and only the network's own is said narrower than the internet
        expect(read).toMatchObject({
            open: [
                {
                    by: 'Cloudflare Tunnel',
                    port: 3000,
                    url: 'https://app.example.com/',
                    wide: true,
                },
                { by: 'Tailscale Funnel', port: 443, wide: true },
                { by: 'its network', port: 8000, wide: false },
                { by: 'a-new-way', port: 9000, wide: true },
            ],
            ports: [],
        });
    });

    test('an engine that sends no declaration has none to draw, and one that cannot be read hides nothing', () => {
        // Given - an answer without them, one with none, and one whose declaration has no port
        const answers = [{}, { declared: [] }, { declared: [{ via: 'lan' }] }];

        // When - each answers
        const [unsaid, none, unread] = answers.map((one) => networkIn({ listening: [], ...one }));

        // Then - no open port for the two first, and an unreadable list for the last
        expect(unsaid).toStrictEqual({ ports: [], signIn: UNSERVED });
        expect(none).toStrictEqual(unsaid);
        expect(unread).toBe('unread');
    });

    test('a port still owed a removal is read as open, to whom it is, and one that cannot be read hides nothing', () => {
        // Given - one the internet still reaches, one the private network does through a Mac, and one with no word for whom
        const owed = [
            { port: 3000, served: 443, to: 'public' },
            { port: 8080, served: 8080, through: 'mini', to: 'private' },
        ];

        // When - the engine answers them, then the one that cannot be read
        const [read, unread] = [owed, [{ port: 3000, served: 443, to: 'soon' }]].map((one) =>
            networkIn({ declared: [], listening: [], owed: one, shares: [] }),
        );

        // Then - each is still open to who it was, and an unreadable one is an unreadable list
        expect(read).toStrictEqual({
            owed: [
                { port: 3000, reach: 'the internet' },
                { port: 8080, reach: 'the private network', through: 'mini' },
            ],
            ports: [],
            signIn: UNSERVED,
        });
        expect(unread).toBe('unread');
    });
});
