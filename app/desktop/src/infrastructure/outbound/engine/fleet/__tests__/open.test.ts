import { describe, expect, test } from 'vitest';

import { UNSERVED } from '../../../../../application/fleet/read.ts';
import { heard, last, line } from './bench.ts';
import { told } from './told.ts';

// value: what the window reads of an answer of `ports.list`.
function networkIn(answer: object) {
    const { engine, fleet } = told();
    const reads = heard(fleet.network('m1'));
    engine.of('ports.list')[0]?.tell(line({ answer }));
    const read = last(reads);
    return read?.kind === 'read' ? read.value : read?.kind;
}

describe('open', () => {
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
        // Given - an older engine, one with none, and one whose declaration has no port
        const answers = [{}, { declared: [] }, { declared: [{ via: 'lan' }] }];

        // When - each answers
        const [older, none, unread] = answers.map((one) => networkIn({ listening: [], ...one }));

        // Then - no open port for the two first, and an unreadable list for the last
        expect(older).toStrictEqual({ ports: [], signIn: UNSERVED });
        expect(none).toStrictEqual(older);
        expect(unread).toBe('unread');
    });
});
