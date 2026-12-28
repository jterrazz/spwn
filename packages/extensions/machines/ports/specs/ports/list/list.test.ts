import { background } from '@spwn/core/engine/extensiontest';

import {
    failure,
    listed,
    listening,
    share,
    shared,
    signedIn,
    unbounded,
} from '../../../__tests__/ports/machines.ts';
import { audience } from '../../../contract/ports.ts';
import { Ports } from '../../../internal/application/ports.ts';
import { brief } from '../../../internal/application/table.ts';

const heard = listening(
    { address: '127.0.0.1', port: 3000 },
    { address: '127.0.0.1', port: 5432 },
    { address: '::1', port: 5432 },
    { address: '0.0.0.0', port: 8080 },
    { address: '127.0.0.1', port: 8081 },
    { address: '192.168.1.20', port: 8081 },
    { address: '100.64.0.1', port: 9000 },
    { address: '::', port: 9100 },
    { address: '127.0.0.1', port: 9200 },
);

describe('list', () => {
    test.each(heard)('testTheListSaysWhoReachesEveryPortThatListens: %s', async (_system, boot) => {
        // Given - a machine whose programs listen on many addresses, sharing 3000 and told 9200 is public
        const p = new Ports(unbounded);
        const box = boot();
        await share(p, box.handle, '3000', audience.private);
        await p.declare(background(), box.handle, { port: '9200', url: '', via: 'lan' });

        // When - its ports are listed, then listed with --all
        const answered = await p.list(background(), box.handle, { all: '' });
        const all = await p.list(background(), box.handle, { all: 'true' });
        const told = await share(p, box.handle, '3000', audience.private);

        // Then - each port says who reaches it by its widest address, the machine's own only with --all
        expect(listed(answered)).toStrictEqual([
            '8080 needs-you *',
            '8081 needs-you 127.0.0.1,192.168.1.20',
            '9000 private 100.64.0.1',
            '9100 needs-you *',
        ]);
        expect([answered.at, told.at]).toStrictEqual(['1970-01-01T00:00:00.000Z', undefined]);
        expect(shared(answered)).toStrictEqual(['3000 private https://box.tail0.ts.net:3000/']);
        expect(listed(all)).toStrictEqual([
            '5432 local 127.0.0.1,::1',
            '8080 needs-you *',
            '8081 needs-you 127.0.0.1,192.168.1.20',
            '9000 private 100.64.0.1',
            '9100 needs-you *',
        ]);
    });

    test.each(listening())(
        'testAMachineWhoseListenersCannotBeReadListsNothing: %s',
        async (_system, boot) => {
            // Given - a machine where nothing listens
            const p = new Ports(unbounded);
            const box = boot();

            // When - it is listed, then listed while its listeners cannot be read
            const answered = await p.list(background(), box.handle, { all: 'true' });
            box.down.add('ss -Hltn').add('lsof -nP -iTCP -sTCP:LISTEN -Fnc');
            const unread = await failure(p.list(background(), box.handle, { all: '' }));

            // Then - the first lists no port, the second nothing and says why
            expect(answered.listening).toStrictEqual([]);
            expect(unread).toBe('ports.unreadable: box: tailscale does not answer');
        },
    );

    test('testAPortDeclaredPublicIsListedUntilTakenBack', async () => {
        // Given - a Mac told that 8080 is public over the local network
        const p = new Ports(unbounded);
        const box = signedIn();
        await p.declare(background(), box.handle, { port: '8080', url: '', via: 'lan' });

        // When - it is declared again by another route, by a route of no name, taken back twice, and unshared
        const declared = await p.declare(background(), box.handle, {
            port: '8080',
            url: 'https://example.com',
            via: 'cloudflare-tunnel',
        });
        const nameless = await failure(
            p.declare(background(), box.handle, { port: '8080', url: '', via: 'carrier-pigeon' }),
        );
        const undeclared = await p.undeclare(background(), box.handle, { port: '8080' });
        const twice = await failure(p.undeclare(background(), box.handle, { port: '8080' }));
        const unshared = await failure(p.unshare(background(), box.handle, { port: '8080' }));

        // Then - the new declaration replaced the old, the rest is refused by name, and nothing ran
        expect(declared.declared).toStrictEqual([
            { port: 8080, url: 'https://example.com', via: 'cloudflare-tunnel' },
        ]);
        expect(undeclared.declared).toStrictEqual([]);
        expect([nameless, twice, unshared]).toStrictEqual([
            'ports.unknown-route: carrier-pigeon',
            'ports.not-declared: box: 8080',
            'ports.not-shared: box: 8080',
        ]);
        expect(box.machine.ran).toStrictEqual([]);
    });

    test('testAnAnswerNeverCarriesADeclaredURLQueryNorFragment: the query and the fragment of a declared URL are kept, and no answer says either', async () => {
        // Given - a Mac, and a URL whose query holds a token and whose fragment holds another
        const p = new Ports(unbounded);
        const box = signedIn();
        const url = 'https://app.example.com:8443/in?token=hunter2#key=opensesame';

        // When - a port is declared reached there, listed, and another port is taken back
        const declared = await p.declare(background(), box.handle, {
            port: '8080',
            url,
            via: 'cloudflare-tunnel',
        });
        const read = await p.list(background(), box.handle, { all: 'true' });
        await p.declare(background(), box.handle, { port: '9090', url: '', via: 'lan' });
        const undeclared = await p.undeclare(background(), box.handle, { port: '9090' });
        const kept = await box.handle.history(background(), 'ports');

        // Then - each answer says the URL to its path alone, and the table kept holds it whole
        const said = [
            { port: 8080, url: 'https://app.example.com:8443/in', via: 'cloudflare-tunnel' },
        ];
        const answers = [declared, read, undeclared];
        expect([
            answers.map((one) => one.declared),
            answers.filter((one) => /hunter2|opensesame|[#?]/u.test(JSON.stringify(one))),
            (kept.at(-1) ?? '').includes(url),
        ]).toStrictEqual([[said, said, said], [], true]);
    });

    test.each([
        'https://user:hunter2@app.example.com/',
        'https://user@app.example.com',
        'https://:hunter2@app.example.com:8443/in',
        'ftp://app.example.com/',
        'app.example.com',
        'file:///etc/hosts',
        'https://',
        'https:///in',
        'https://-o/',
        'https://app.example.com:port/',
        'https://app.example.com/a b',
        'https://app.example.com/\u001B[2J',
    ])(
        'testADeclaredURLThatIsNoneChangesNothing: %s is refused before anything changes',
        async (url) => {
            // Given - a Mac told that 8080 is public over the local network
            const p = new Ports(unbounded);
            const box = signedIn();
            await p.declare(background(), box.handle, { port: '8080', url: '', via: 'lan' });

            // When - it is declared again with a URL that is none, then listed
            const refused = await failure(
                p.declare(background(), box.handle, {
                    port: '8080',
                    url,
                    via: 'cloudflare-tunnel',
                }),
            );
            const ran = [...box.machine.ran];
            const read = await p.list(background(), box.handle, { all: '' });

            // Then - it is refused by its machine and its port, never by its words, and the declaration is what it was
            expect([refused, read.declared, ran]).toStrictEqual([
                'ports.bad-url: box: 8080',
                [{ port: 8080, via: 'lan' }],
                [],
            ]);
        },
    );

    test('testAURLKeptThatIsNoneIsNotAnswered: a table written before a declaration refused a URL answers its port and its route alone', async () => {
        // Given - a Mac whose table keeps a URL that names a user and a password, and one of no scheme
        const p = new Ports(unbounded);
        const box = signedIn();
        await box.handle.remember(
            background(),
            'ports',
            JSON.stringify({
                shares: [],
                declared: [
                    { port: 8080, via: 'lan', url: 'https://user:hunter2@app.example.com/in' },
                    { port: 9090, via: 'lan', url: 'app.example.com?token=hunter2' },
                ],
                owed: [],
            }),
        );

        // When - its ports are listed
        const read = await p.list(background(), box.handle, { all: '' });

        // Then - each declaration is answered with no URL, and nothing of either crossed
        expect([read.declared, JSON.stringify(read).includes('hunter2')]).toStrictEqual([
            [
                { port: 8080, via: 'lan' },
                { port: 9090, via: 'lan' },
            ],
            false,
        ]);
    });

    test('testTheBriefCountsTheSharesAndThePublicOnes', async () => {
        // Given - a Mac that shares nothing, and the line the page says of it
        const p = new Ports(unbounded);
        const box = signedIn();
        const before = await brief(background(), box.handle);

        // When - it shares a port to the internet and another to the tailnet
        await share(p, box.handle, '3000', audience.public);
        await share(p, box.handle, '4000', audience.private);
        const after = await brief(background(), box.handle);

        // Then - the line counts both, and the public one
        expect([before, after]).toStrictEqual(['Nothing shared', '2 shared · 1 public']);
    });
});
